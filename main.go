// EpiLog: a self-hosted, shared log for a child's epilepsy care.
//
// It is a PocketBase application: the database, file storage, logins and the
// admin dashboard (at /_/) come from PocketBase; the phone app is embedded
// from ./web and served at /.
package main

import (
	"context"
	"embed"
	"io/fs"
	"log"
	"os"
	"strings"
	"time"

	"github.com/pocketbase/pocketbase"
	"github.com/pocketbase/pocketbase/apis"
	"github.com/pocketbase/pocketbase/core"
	"github.com/pocketbase/pocketbase/plugins/migratecmd"

	"github.com/huangulo/epilog/internal/sharepoint"
	_ "github.com/huangulo/epilog/migrations"
)

//go:embed all:web
var webFiles embed.FS

func main() {
	app := pocketbase.New()

	migratecmd.MustRegister(app, app.RootCmd, migratecmd.Config{Automigrate: false})

	var sp *sharepoint.Client
	if cfg := sharepoint.ConfigFromEnv(); cfg != nil {
		sp = sharepoint.New(*cfg)
	}

	registerEntryHooks(app)
	registerAlerts(app)
	registerVideoRoutes(app, sp)
	registerOffload(app, sp)
	registerBackups(app, sp)

	app.OnServe().BindFunc(func(se *core.ServeEvent) error {
		web, err := fs.Sub(webFiles, "web")
		if err != nil {
			return err
		}
		se.Router.GET("/{path...}", apis.Static(web, true))

		if sp != nil {
			go func() {
				ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
				defer cancel()
				if err := sp.Check(ctx); err != nil {
					app.Logger().Error("SharePoint is configured but cannot be reached", "error", err.Error())
				} else {
					app.Logger().Info("SharePoint connection OK")
				}
			}()
		}
		return se.Next()
	})

	if err := app.Start(); err != nil {
		log.Fatal(err)
	}
}

func envDefault(key, def string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return def
}
