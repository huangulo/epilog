package main

import (
	"context"
	"fmt"
	"net/http"
	"path"
	"strconv"
	"sync"
	"time"

	"github.com/pocketbase/pocketbase/apis"
	"github.com/pocketbase/pocketbase/core"
	"github.com/pocketbase/pocketbase/tools/filesystem"
	"github.com/pocketbase/pocketbase/tools/routine"

	"github.com/huangulo/epilog/internal/sharepoint"
)

const videoFolder = "videos"

// registerVideoRoutes adds:
//
//	GET    /api/epilog/events/{id}/video  -> {"url": "..."} a playable link for a video kept in SharePoint
//	DELETE /api/epilog/events/{id}/video  -> removes the video, wherever it is stored
func registerVideoRoutes(app core.App, sp *sharepoint.Client) {
	app.OnServe().BindFunc(func(se *core.ServeEvent) error {
		g := se.Router.Group("/api/epilog")
		g.Bind(apis.RequireAuth("users"))

		g.GET("/events/{id}/video", func(e *core.RequestEvent) error {
			record, err := findAccessibleEvent(e)
			if err != nil {
				return err
			}
			remoteID := record.GetString("video_remote_id")
			if remoteID == "" {
				return e.NotFoundError("This entry has no video in SharePoint.", nil)
			}
			if sp == nil {
				return e.InternalServerError("The video is in SharePoint, but SharePoint is not configured on the server.", nil)
			}
			item, err := sp.GetItem(e.Request.Context(), remoteID)
			if err != nil {
				if sharepoint.IsNotFound(err) {
					return e.NotFoundError("The video was not found in SharePoint.", nil)
				}
				return e.InternalServerError("Could not reach SharePoint.", err)
			}
			if item.DownloadURL == "" {
				return e.InternalServerError("SharePoint did not return a download link.", nil)
			}
			// The link is pre-authenticated and short-lived (about an hour),
			// so family members never need a SharePoint login.
			e.Response.Header().Set("Cache-Control", "no-store")
			return e.JSON(http.StatusOK, map[string]any{"url": item.DownloadURL, "name": record.GetString("video_remote_name")})
		})

		g.DELETE("/events/{id}/video", func(e *core.RequestEvent) error {
			record, err := findAccessibleEvent(e)
			if err != nil {
				return err
			}
			if id := record.GetString("video_remote_id"); id != "" && sp != nil {
				if err := sp.Delete(e.Request.Context(), id); err != nil {
					return e.InternalServerError("Could not delete the video from SharePoint.", err)
				}
			}
			record.Set("video", []string{})
			record.Set("video_remote_id", "")
			record.Set("video_remote_name", "")
			if err := e.App.Save(record); err != nil {
				return e.InternalServerError("Could not update the entry.", err)
			}
			return e.NoContent(http.StatusNoContent)
		})
		return se.Next()
	})

	// When an entry is deleted, delete its SharePoint video too.
	app.OnRecordAfterDeleteSuccess("events").BindFunc(func(e *core.RecordEvent) error {
		if id := e.Record.GetString("video_remote_id"); id != "" && sp != nil {
			routine.FireAndForget(func() {
				ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
				defer cancel()
				if err := sp.Delete(ctx, id); err != nil {
					e.App.Logger().Error("Could not delete SharePoint video", "item", id, "error", err.Error())
				}
			})
		}
		return e.Next()
	})

	// A new video replaces one that was already moved to SharePoint.
	app.OnRecordAfterUpdateSuccess("events").BindFunc(func(e *core.RecordEvent) error {
		id := e.Record.GetString("video_remote_id")
		if id == "" || e.Record.GetString("video") == "" {
			return e.Next()
		}
		e.Record.Set("video_remote_id", "")
		e.Record.Set("video_remote_name", "")
		if err := e.App.Save(e.Record); err != nil {
			return err
		}
		if sp != nil {
			routine.FireAndForget(func() {
				ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
				defer cancel()
				_ = sp.Delete(ctx, id)
			})
		}
		return e.Next()
	})
}

func findAccessibleEvent(e *core.RequestEvent) (*core.Record, error) {
	record, err := e.App.FindRecordById("events", e.Request.PathValue("id"))
	if err != nil {
		return nil, e.NotFoundError("Entry not found.", nil)
	}
	info, err := e.RequestInfo()
	if err != nil {
		return nil, e.BadRequestError("", err)
	}
	ok, err := e.App.CanAccessRecord(record, info, record.Collection().ViewRule)
	if err != nil || !ok {
		return nil, e.NotFoundError("Entry not found.", nil)
	}
	return record, nil
}

// registerOffload moves videos to SharePoint and deletes the local copy.
// It runs every 15 minutes when SharePoint is configured.
//
//	EPILOG_VIDEO_OFFLOAD_DAYS  keep videos on the server this many days first (default 0)
func registerOffload(app core.App, sp *sharepoint.Client) {
	if sp == nil {
		return
	}
	days, err := strconv.ParseFloat(envDefault("EPILOG_VIDEO_OFFLOAD_DAYS", "0"), 64)
	if err != nil || days < 0 {
		days = 0
	}
	// Never touch a video in its first 10 minutes, so a just-saved entry
	// can still be edited without racing the move.
	settle, err := time.ParseDuration(envDefault("EPILOG_OFFLOAD_MIN_AGE", "10m"))
	if err != nil {
		settle = 10 * time.Minute
	}
	minAge := max(time.Duration(days*24*float64(time.Hour)), settle)

	var running sync.Mutex
	app.Cron().MustAdd("epilog_video_offload", envDefault("EPILOG_OFFLOAD_CRON", "*/15 * * * *"), func() {
		if !running.TryLock() {
			return
		}
		defer running.Unlock()
		if n, err := offloadVideos(app, sp, minAge); err != nil {
			app.Logger().Error("Video move to SharePoint stopped", "moved", n, "error", err.Error())
		} else if n > 0 {
			app.Logger().Info("Videos moved to SharePoint", "moved", n)
		}
	})
}

func offloadVideos(app core.App, sp *sharepoint.Client, minAge time.Duration) (int, error) {
	cutoff := time.Now().UTC().Add(-minAge).Format("2006-01-02 15:04:05.000Z")
	records, err := app.FindRecordsByFilter("events", "video != '' && created <= {:cutoff}", "created", 50, 0, map[string]any{"cutoff": cutoff})
	if err != nil {
		return 0, err
	}
	if len(records) == 0 {
		return 0, nil
	}
	fsys, err := app.NewFilesystem()
	if err != nil {
		return 0, err
	}
	defer fsys.Close()

	moved := 0
	for _, r := range records {
		if err := offloadOne(app, sp, fsys, r); err != nil {
			return moved, fmt.Errorf("entry %s: %w", r.Id, err)
		}
		moved++
	}
	return moved, nil
}

func offloadOne(app core.App, sp *sharepoint.Client, fsys *filesystem.System, r *core.Record) error {
	filename := r.GetString("video")
	key := r.BaseFilesPath() + "/" + filename
	reader, err := fsys.GetReader(key)
	if err != nil {
		return fmt.Errorf("open local video: %w", err)
	}
	defer reader.Close()

	started := r.GetDateTime("started_at").Time()
	if started.IsZero() {
		started = r.GetDateTime("created").Time()
	}
	// e.g. 2026-12-10_1432_convulsion_abc123.mp4 in a per-month folder
	name := fmt.Sprintf("%s_%s_%s%s", started.UTC().Format("2006-01-02_1504"), r.GetString("type"), r.Id, path.Ext(filename))
	sub := videoFolder + "/" + started.UTC().Format("2006-01")

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Minute)
	defer cancel()
	item, err := sp.Upload(ctx, sub, name, reader, reader.Size())
	if err != nil {
		return fmt.Errorf("upload: %w", err)
	}
	if item.Size != 0 && item.Size != reader.Size() {
		_ = sp.Delete(ctx, item.ID)
		return fmt.Errorf("uploaded size %d does not match local size %d", item.Size, reader.Size())
	}
	reader.Close()

	// Re-read the entry: it may have changed during the upload.
	fresh, err := app.FindRecordById("events", r.Id)
	if err != nil || fresh.GetString("video") != filename {
		// Entry deleted or video replaced meanwhile: drop the copy we just made.
		_ = sp.Delete(ctx, item.ID)
		return nil
	}
	fresh.Set("video_remote_id", item.ID)
	fresh.Set("video_remote_name", sub+"/"+item.Name)
	fresh.Set("video", []string{}) // PocketBase deletes the local file after the save
	if err := app.Save(fresh); err != nil {
		_ = sp.Delete(ctx, item.ID)
		return fmt.Errorf("save entry: %w", err)
	}
	return nil
}
