package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"os"
	"slices"
	"strings"
	"time"

	"github.com/pocketbase/pocketbase/core"
	"github.com/pocketbase/pocketbase/tools/routine"
)

// registerAlerts posts new seizure entries to a webhook (for example an n8n
// Webhook node) so caregivers can be notified by Telegram, WhatsApp, email...
//
//	ALERT_WEBHOOK_URL     where to POST (alerts are off when empty)
//	ALERT_WEBHOOK_SECRET  optional, sent as the X-EpiLog-Secret header
//	ALERT_TYPES           comma-separated event types to send (default "crisis")
//	APP_URL               public URL of the app, used for the link in the alert
func registerAlerts(app core.App) {
	hookURL := strings.TrimSpace(os.Getenv("ALERT_WEBHOOK_URL"))
	if hookURL == "" {
		return
	}
	secret := os.Getenv("ALERT_WEBHOOK_SECRET")
	types := strings.Split(envDefault("ALERT_TYPES", "crisis"), ",")
	for i := range types {
		types[i] = strings.TrimSpace(types[i])
	}
	appURL := strings.TrimRight(os.Getenv("APP_URL"), "/")
	client := &http.Client{Timeout: 20 * time.Second}

	app.OnRecordAfterCreateSuccess("events").BindFunc(func(e *core.RecordEvent) error {
		r := e.Record
		if !slices.Contains(types, r.GetString("type")) && !slices.Contains(types, "*") {
			return e.Next()
		}
		payload := map[string]any{
			"id":           r.Id,
			"type":         r.GetString("type"),
			"started_at":   r.GetDateTime("started_at").String(),
			"duration_sec": r.GetFloat("duration_sec"),
			"count":        r.GetInt("count"),
			"convulsed":    r.GetBool("convulsed"),
			"location":     r.GetString("location"),
			"triggers":     r.GetStringSlice("triggers"),
			"description":  r.GetString("description"),
		}
		if child, err := e.App.FindRecordById("children", r.GetString("child")); err == nil {
			payload["child"] = child.GetString("name")
		}
		if u, err := e.App.FindRecordById("users", r.GetString("logged_by")); err == nil {
			payload["logged_by"] = firstNonEmpty(u.GetString("name"), u.GetString("username"))
		}
		if appURL != "" {
			payload["link"] = appURL + "/#/entry/events/" + r.Id
		}
		body, _ := json.Marshal(payload)
		routine.FireAndForget(func() {
			req, err := http.NewRequest(http.MethodPost, hookURL, bytes.NewReader(body))
			if err != nil {
				return
			}
			req.Header.Set("Content-Type", "application/json")
			if secret != "" {
				req.Header.Set("X-EpiLog-Secret", secret)
			}
			res, err := client.Do(req)
			if err != nil {
				e.App.Logger().Error("Alert webhook failed", "error", err.Error())
				return
			}
			res.Body.Close()
			if res.StatusCode >= 300 {
				e.App.Logger().Error("Alert webhook answered with an error", "status", res.StatusCode)
			}
		})
		return e.Next()
	})
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if v != "" {
			return v
		}
	}
	return ""
}
