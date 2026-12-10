package main

import (
	"github.com/pocketbase/pocketbase/core"
)

// Collections whose entries remember who logged them.
var loggedCollections = []string{"events", "doses", "screen_time", "appointments"}

// Fields only the server may set.
var serverOnlyEventFields = []string{"video_remote_id", "video_remote_name"}

func registerEntryHooks(app core.App) {
	// The author of an entry is always the signed-in person, never what the client sends.
	app.OnRecordCreateRequest(loggedCollections...).BindFunc(func(e *core.RecordRequestEvent) error {
		if e.Auth != nil && !e.HasSuperuserAuth() {
			e.Record.Set("logged_by", e.Auth.Id)
		}
		if e.Record.Collection().Name == "events" && !e.HasSuperuserAuth() {
			for _, f := range serverOnlyEventFields {
				e.Record.Set(f, "")
			}
		}
		return e.Next()
	})

	app.OnRecordUpdateRequest(loggedCollections...).BindFunc(func(e *core.RecordRequestEvent) error {
		if !e.HasSuperuserAuth() {
			original := e.Record.Original()
			e.Record.Set("logged_by", original.Get("logged_by"))
			if e.Record.Collection().Name == "events" {
				for _, f := range serverOnlyEventFields {
					e.Record.Set(f, original.Get(f))
				}
			}
		}
		return e.Next()
	})
}
