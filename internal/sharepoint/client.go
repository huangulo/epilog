// Package sharepoint is a small Microsoft Graph client used to move videos
// and backups into a SharePoint document library.
//
// It uses the OAuth2 client-credentials flow of an Entra ID app registration.
package sharepoint

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"sync"
	"time"
)

// chunkSize must be a multiple of 320 KiB (Graph requirement).
const chunkSize = 320 * 1024 * 32 // 10 MiB

type Config struct {
	TenantID     string
	ClientID     string
	ClientSecret string
	// SiteURL is the SharePoint site, e.g. "contoso.sharepoint.com/sites/EpiLog".
	SiteURL string
	// Folder is the folder inside the site's default document library, e.g. "EpiLog".
	Folder string

	// Overridable for tests.
	GraphBase string
	LoginBase string
}

// ConfigFromEnv reads the SP_* environment variables.
// It returns nil when SharePoint is not configured.
func ConfigFromEnv() *Config {
	c := &Config{
		TenantID:     os.Getenv("SP_TENANT_ID"),
		ClientID:     os.Getenv("SP_CLIENT_ID"),
		ClientSecret: os.Getenv("SP_CLIENT_SECRET"),
		SiteURL:      os.Getenv("SP_SITE_URL"),
		Folder:       strings.Trim(os.Getenv("SP_FOLDER"), "/"),
		GraphBase:    os.Getenv("SP_GRAPH_BASE"),
		LoginBase:    os.Getenv("SP_LOGIN_BASE"),
	}
	if c.TenantID == "" || c.ClientID == "" || c.ClientSecret == "" || c.SiteURL == "" {
		return nil
	}
	if c.Folder == "" {
		c.Folder = "EpiLog"
	}
	if c.GraphBase == "" {
		c.GraphBase = "https://graph.microsoft.com/v1.0"
	}
	if c.LoginBase == "" {
		c.LoginBase = "https://login.microsoftonline.com"
	}
	return c
}

type Client struct {
	cfg  Config
	http *http.Client

	mu       sync.Mutex
	token    string
	tokenExp time.Time
	driveID  string
}

func New(cfg Config) *Client {
	return &Client{cfg: cfg, http: &http.Client{Timeout: 10 * time.Minute}}
}

type Item struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Size        int64  `json:"size"`
	DownloadURL string `json:"@microsoft.graph.downloadUrl"`
	Created     string `json:"createdDateTime"`
}

// ------------------------------------------------------------------ auth

func (c *Client) accessToken(ctx context.Context) (string, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.token != "" && time.Now().Before(c.tokenExp) {
		return c.token, nil
	}
	form := url.Values{
		"grant_type":    {"client_credentials"},
		"client_id":     {c.cfg.ClientID},
		"client_secret": {c.cfg.ClientSecret},
		"scope":         {"https://graph.microsoft.com/.default"},
	}
	endpoint := fmt.Sprintf("%s/%s/oauth2/v2.0/token", c.cfg.LoginBase, url.PathEscape(c.cfg.TenantID))
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, strings.NewReader(form.Encode()))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	res, err := c.http.Do(req)
	if err != nil {
		return "", err
	}
	defer res.Body.Close()
	var body struct {
		AccessToken string `json:"access_token"`
		ExpiresIn   int    `json:"expires_in"`
		Error       string `json:"error"`
		Desc        string `json:"error_description"`
	}
	if err := json.NewDecoder(res.Body).Decode(&body); err != nil {
		return "", fmt.Errorf("token response: %w", err)
	}
	if res.StatusCode != http.StatusOK || body.AccessToken == "" {
		return "", fmt.Errorf("token request failed (%d): %s %s", res.StatusCode, body.Error, body.Desc)
	}
	c.token = body.AccessToken
	c.tokenExp = time.Now().Add(time.Duration(body.ExpiresIn-120) * time.Second)
	return c.token, nil
}

// graph sends an authenticated request to Graph and decodes a JSON answer into out (if not nil).
func (c *Client) graph(ctx context.Context, method, path string, in any, out any) error {
	tok, err := c.accessToken(ctx)
	if err != nil {
		return err
	}
	var body io.Reader
	if in != nil {
		b, err := json.Marshal(in)
		if err != nil {
			return err
		}
		body = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(ctx, method, c.cfg.GraphBase+path, body)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+tok)
	if in != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	res, err := c.http.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode >= 300 {
		msg, _ := io.ReadAll(io.LimitReader(res.Body, 2000))
		return &HTTPError{Status: res.StatusCode, Body: string(msg)}
	}
	if out != nil {
		return json.NewDecoder(res.Body).Decode(out)
	}
	return nil
}

type HTTPError struct {
	Status int
	Body   string
}

func (e *HTTPError) Error() string { return fmt.Sprintf("graph error %d: %s", e.Status, e.Body) }

func IsNotFound(err error) bool {
	var he *HTTPError
	return errors.As(err, &he) && he.Status == http.StatusNotFound
}

// ------------------------------------------------------------------ drive

// drive resolves (once) the id of the site's default document library.
func (c *Client) drive(ctx context.Context) (string, error) {
	c.mu.Lock()
	id := c.driveID
	c.mu.Unlock()
	if id != "" {
		return id, nil
	}
	site := strings.TrimPrefix(strings.TrimPrefix(c.cfg.SiteURL, "https://"), "http://")
	host, path, _ := strings.Cut(strings.TrimRight(site, "/"), "/")
	sitePath := "/sites/" + host
	if path != "" {
		sitePath += ":/" + path + ":"
	}
	var d struct {
		ID string `json:"id"`
	}
	if err := c.graph(ctx, http.MethodGet, sitePath+"/drive?$select=id", nil, &d); err != nil {
		return "", fmt.Errorf("resolve SharePoint site %q: %w", c.cfg.SiteURL, err)
	}
	c.mu.Lock()
	c.driveID = d.ID
	c.mu.Unlock()
	return d.ID, nil
}

func escapePath(p string) string {
	parts := strings.Split(strings.Trim(p, "/"), "/")
	for i, s := range parts {
		parts[i] = url.PathEscape(s)
	}
	return strings.Join(parts, "/")
}

// Check verifies that the credentials work and the site can be reached.
func (c *Client) Check(ctx context.Context) error {
	_, err := c.drive(ctx)
	return err
}

// Upload stores r (of the given size) at Folder/subfolder/name and returns the new item.
// An existing file with the same name is kept and the new one renamed.
func (c *Client) Upload(ctx context.Context, subfolder, name string, r io.Reader, size int64) (*Item, error) {
	driveID, err := c.drive(ctx)
	if err != nil {
		return nil, err
	}
	target := escapePath(c.cfg.Folder + "/" + subfolder + "/" + name)
	var sess struct {
		UploadURL string `json:"uploadUrl"`
	}
	in := map[string]any{"item": map[string]any{"@microsoft.graph.conflictBehavior": "rename"}}
	if err := c.graph(ctx, http.MethodPost, "/drives/"+driveID+"/root:/"+target+":/createUploadSession", in, &sess); err != nil {
		return nil, fmt.Errorf("create upload session: %w", err)
	}
	if size == 0 {
		return nil, errors.New("refusing to upload an empty file")
	}

	buf := make([]byte, chunkSize)
	var offset int64
	for offset < size {
		n, err := io.ReadFull(r, buf[:min(int64(chunkSize), size-offset)])
		if err != nil {
			c.cancelSession(sess.UploadURL)
			return nil, fmt.Errorf("read source at %d: %w", offset, err)
		}
		item, err := c.putChunk(ctx, sess.UploadURL, buf[:n], offset, size)
		if err != nil {
			c.cancelSession(sess.UploadURL)
			return nil, err
		}
		offset += int64(n)
		if item != nil {
			if offset != size {
				return nil, fmt.Errorf("upload finished early at %d of %d bytes", offset, size)
			}
			return item, nil
		}
	}
	return nil, errors.New("upload ended without a final item")
}

func (c *Client) putChunk(ctx context.Context, uploadURL string, chunk []byte, offset, total int64) (*Item, error) {
	var lastErr error
	for attempt := 0; attempt < 4; attempt++ {
		if attempt > 0 {
			select {
			case <-ctx.Done():
				return nil, ctx.Err()
			case <-time.After(time.Duration(attempt*attempt) * 2 * time.Second):
			}
		}
		// The upload URL is pre-authenticated: no Authorization header.
		req, err := http.NewRequestWithContext(ctx, http.MethodPut, uploadURL, bytes.NewReader(chunk))
		if err != nil {
			return nil, err
		}
		req.ContentLength = int64(len(chunk))
		req.Header.Set("Content-Range", fmt.Sprintf("bytes %d-%d/%d", offset, offset+int64(len(chunk))-1, total))
		res, err := c.http.Do(req)
		if err != nil {
			lastErr = err
			continue
		}
		switch {
		case res.StatusCode == http.StatusAccepted:
			res.Body.Close()
			return nil, nil
		case res.StatusCode == http.StatusOK || res.StatusCode == http.StatusCreated:
			var item Item
			err := json.NewDecoder(res.Body).Decode(&item)
			res.Body.Close()
			if err != nil || item.ID == "" {
				return nil, fmt.Errorf("decode final upload item: %v", err)
			}
			return &item, nil
		default:
			msg, _ := io.ReadAll(io.LimitReader(res.Body, 2000))
			res.Body.Close()
			lastErr = &HTTPError{Status: res.StatusCode, Body: string(msg)}
			if res.StatusCode < 500 && res.StatusCode != http.StatusTooManyRequests {
				return nil, lastErr
			}
		}
	}
	return nil, fmt.Errorf("upload chunk at %d: %w", offset, lastErr)
}

func (c *Client) cancelSession(uploadURL string) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodDelete, uploadURL, nil)
	if err != nil {
		return
	}
	if res, err := c.http.Do(req); err == nil {
		res.Body.Close()
	}
}

// GetItem returns the item, including a short-lived pre-authenticated DownloadURL.
func (c *Client) GetItem(ctx context.Context, id string) (*Item, error) {
	driveID, err := c.drive(ctx)
	if err != nil {
		return nil, err
	}
	var item Item
	if err := c.graph(ctx, http.MethodGet, "/drives/"+driveID+"/items/"+url.PathEscape(id), nil, &item); err != nil {
		return nil, err
	}
	return &item, nil
}

// Delete removes an item (it goes to the site's recycle bin). A missing item is not an error.
func (c *Client) Delete(ctx context.Context, id string) error {
	driveID, err := c.drive(ctx)
	if err != nil {
		return err
	}
	err = c.graph(ctx, http.MethodDelete, "/drives/"+driveID+"/items/"+url.PathEscape(id), nil, nil)
	if IsNotFound(err) {
		return nil
	}
	return err
}

// List returns the files in Folder/subfolder. A missing folder gives an empty list.
func (c *Client) List(ctx context.Context, subfolder string) ([]Item, error) {
	driveID, err := c.drive(ctx)
	if err != nil {
		return nil, err
	}
	path := "/drives/" + driveID + "/root:/" + escapePath(c.cfg.Folder+"/"+subfolder) + ":/children?$top=999&$select=id,name,size,createdDateTime"
	var out []Item
	for path != "" {
		var page struct {
			Value []Item `json:"value"`
			Next  string `json:"@odata.nextLink"`
		}
		if err := c.graph(ctx, http.MethodGet, path, nil, &page); err != nil {
			if IsNotFound(err) {
				return out, nil
			}
			return nil, err
		}
		out = append(out, page.Value...)
		path = strings.TrimPrefix(page.Next, c.cfg.GraphBase)
	}
	return out, nil
}
