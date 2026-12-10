package main

import (
	"context"
	"fmt"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/pocketbase/pocketbase/core"

	"github.com/huangulo/epilog/internal/sharepoint"
)

const backupFolder = "backups"

// registerBackups makes a full backup (database + files still on the server)
// on a schedule. With SharePoint configured, the zip is uploaded there and the
// local copy deleted; otherwise it stays in pb_data/backups.
//
//	EPILOG_BACKUP_CRON  cron expression in UTC (default "30 8 * * *" = 3:30 AM in UTC-5)
//	EPILOG_BACKUP_KEEP  how many backups to keep (default 14)
func registerBackups(app core.App, sp *sharepoint.Client) {
	expr := envDefault("EPILOG_BACKUP_CRON", "30 8 * * *")
	if expr == "off" {
		return
	}
	keep, err := strconv.Atoi(envDefault("EPILOG_BACKUP_KEEP", "14"))
	if err != nil || keep < 1 {
		keep = 14
	}
	app.Cron().MustAdd("epilog_backup", expr, func() {
		if err := runBackup(app, sp, keep); err != nil {
			app.Logger().Error("Backup failed", "error", err.Error())
		}
	})
}

func runBackup(app core.App, sp *sharepoint.Client, keep int) error {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Hour)
	defer cancel()

	name := "epilog_" + time.Now().UTC().Format("20060102_1504") + ".zip"
	if err := app.CreateBackup(ctx, name); err != nil {
		return fmt.Errorf("create: %w", err)
	}
	bfs, err := app.NewBackupsFilesystem()
	if err != nil {
		return err
	}
	defer bfs.Close()

	if sp == nil {
		return pruneLocalBackups(app, keep)
	}

	reader, err := bfs.GetReader(name)
	if err != nil {
		return fmt.Errorf("open: %w", err)
	}
	_, err = sp.Upload(ctx, backupFolder, name, reader, reader.Size())
	reader.Close()
	if err != nil {
		return fmt.Errorf("upload (local copy kept): %w", err)
	}
	if err := bfs.Delete(name); err != nil {
		app.Logger().Warn("Backup uploaded but local copy not deleted", "file", name, "error", err.Error())
	}
	app.Logger().Info("Backup uploaded to SharePoint", "file", name)

	// Keep only the newest backups in SharePoint (deleted ones go to the recycle bin).
	items, err := sp.List(ctx, backupFolder)
	if err != nil {
		return fmt.Errorf("list remote backups: %w", err)
	}
	var ours []sharepoint.Item
	for _, it := range items {
		if strings.HasPrefix(it.Name, "epilog_") && strings.HasSuffix(it.Name, ".zip") {
			ours = append(ours, it)
		}
	}
	sort.Slice(ours, func(i, j int) bool { return ours[i].Name > ours[j].Name })
	for i := keep; i < len(ours); i++ {
		if err := sp.Delete(ctx, ours[i].ID); err != nil {
			app.Logger().Warn("Could not delete old SharePoint backup", "file", ours[i].Name, "error", err.Error())
		}
	}
	return nil
}

func pruneLocalBackups(app core.App, keep int) error {
	bfs, err := app.NewBackupsFilesystem()
	if err != nil {
		return err
	}
	defer bfs.Close()
	objs, err := bfs.List("")
	if err != nil {
		return err
	}
	var names []string
	for _, o := range objs {
		if strings.HasPrefix(o.Key, "epilog_") && strings.HasSuffix(o.Key, ".zip") {
			names = append(names, o.Key)
		}
	}
	sort.Sort(sort.Reverse(sort.StringSlice(names)))
	for i := keep; i < len(names); i++ {
		_ = bfs.Delete(names[i])
	}
	return nil
}
