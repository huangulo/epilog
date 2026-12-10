package migrations

import (
	"github.com/pocketbase/pocketbase/core"
	m "github.com/pocketbase/pocketbase/migrations"
	"github.com/pocketbase/pocketbase/tools/types"
)

// Every signed-in family member can read and write everything.
// Accounts are created by the admin in the dashboard (no self sign-up).
const signedIn = "@request.auth.id != ''"

// Entries can be deleted only by the person who logged them
// (the admin can always clean up from the dashboard).
const ownEntry = "@request.auth.id != '' && logged_by = @request.auth.id"

func init() {
	m.Register(func(app core.App) error {
		// ---------------------------------------------------------- users
		users, err := app.FindCollectionByNameOrId("users")
		if err != nil {
			return err
		}
		users.ListRule = types.Pointer(signedIn) // so entries can show who logged them
		users.ViewRule = types.Pointer(signedIn)
		users.CreateRule = nil // only the admin creates accounts
		users.UpdateRule = types.Pointer("id = @request.auth.id")
		users.DeleteRule = nil
		users.Fields.Add(&core.TextField{
			Name:     "username",
			Required: true,
			Min:      2,
			Max:      40,
			Pattern:  `^[a-zA-Z0-9_.\-]+$`,
		})
		if f, ok := users.Fields.GetByName("email").(*core.EmailField); ok {
			f.Required = false
		}
		users.AddIndex("idx_users_username", true, "username", "")
		users.PasswordAuth.Enabled = true
		users.PasswordAuth.IdentityFields = []string{"username", "email"}
		users.OTP.Enabled = false
		users.MFA.Enabled = false
		users.OAuth2.Enabled = false
		users.AuthToken.Duration = 60 * 60 * 24 * 90 // stay signed in for 90 days
		if err := app.Save(users); err != nil {
			return err
		}

		// ---------------------------------------------------------- children
		children := core.NewBaseCollection("children")
		setRules(children, signedIn, signedIn)
		children.Fields.Add(
			&core.TextField{Name: "name", Required: true, Max: 100},
			&core.DateField{Name: "birthdate"},
			&core.TextField{Name: "diagnosis", Max: 500},
			&core.TextField{Name: "notes", Max: 5000},
		)
		addTimestamps(children)
		if err := app.Save(children); err != nil {
			return err
		}

		// ---------------------------------------------------------- events (seizures)
		events := core.NewBaseCollection("events")
		setRules(events, signedIn, ownEntry)
		events.Fields.Add(
			&core.RelationField{Name: "child", Required: true, CollectionId: children.Id, MaxSelect: 1, CascadeDelete: true},
			&core.SelectField{Name: "type", Required: true, MaxSelect: 1, Values: []string{"absence", "convulsion", "myoclonic", "aura", "other"}},
			&core.DateField{Name: "started_at", Required: true},
			&core.NumberField{Name: "duration_sec", Min: types.Pointer(0.0)},
			&core.NumberField{Name: "count", Min: types.Pointer(1.0), OnlyInt: true},
			&core.SelectField{Name: "location", MaxSelect: 1, Values: []string{"home", "school", "outside", "other"}},
			&core.SelectField{Name: "triggers", MaxSelect: 8, Values: []string{"poor_sleep", "missed_dose", "screens", "flashing_lights", "fever_illness", "stress", "hunger", "other"}},
			&core.TextField{Name: "description", Max: 5000},
			&core.TextField{Name: "recovery", Max: 2000},
			&core.FileField{Name: "video", MaxSelect: 1, MaxSize: 1 << 30, Protected: true,
				MimeTypes: []string{"video/mp4", "video/quicktime", "video/webm", "video/3gpp", "video/x-matroska", "video/x-m4v"}},
			// set by the server when the video is moved to SharePoint
			&core.TextField{Name: "video_remote_id", Max: 200, Hidden: false},
			&core.TextField{Name: "video_remote_name", Max: 300},
			&core.RelationField{Name: "logged_by", CollectionId: users.Id, MaxSelect: 1},
		)
		addTimestamps(events)
		events.AddIndex("idx_events_child_started", false, "child, started_at", "")
		if err := app.Save(events); err != nil {
			return err
		}

		// ---------------------------------------------------------- medications
		meds := core.NewBaseCollection("medications")
		setRules(meds, signedIn, signedIn)
		meds.Fields.Add(
			&core.RelationField{Name: "child", Required: true, CollectionId: children.Id, MaxSelect: 1, CascadeDelete: true},
			&core.TextField{Name: "name", Required: true, Max: 100},
			&core.NumberField{Name: "dose", Min: types.Pointer(0.0)},
			&core.TextField{Name: "unit", Max: 20},
			// list of "HH:MM" strings, e.g. ["07:00","19:00"]
			&core.JSONField{Name: "times", MaxSize: 2000},
			&core.BoolField{Name: "active"},
			&core.DateField{Name: "started_on"},
			&core.TextField{Name: "notes", Max: 2000},
		)
		addTimestamps(meds)
		if err := app.Save(meds); err != nil {
			return err
		}

		// ---------------------------------------------------------- doses
		doses := core.NewBaseCollection("doses")
		setRules(doses, signedIn, ownEntry)
		doses.Fields.Add(
			&core.RelationField{Name: "child", Required: true, CollectionId: children.Id, MaxSelect: 1, CascadeDelete: true},
			&core.RelationField{Name: "medication", Required: true, CollectionId: meds.Id, MaxSelect: 1, CascadeDelete: true},
			&core.SelectField{Name: "status", Required: true, MaxSelect: 1, Values: []string{"taken", "missed", "extra"}},
			// the planned slot ("07:00") when this dose belongs to the schedule
			&core.TextField{Name: "slot", Max: 5},
			// the local calendar day of the slot, "YYYY-MM-DD"
			&core.TextField{Name: "day", Max: 10},
			&core.DateField{Name: "taken_at", Required: true},
			&core.NumberField{Name: "amount", Min: types.Pointer(0.0)},
			&core.TextField{Name: "notes", Max: 2000},
			&core.RelationField{Name: "logged_by", CollectionId: users.Id, MaxSelect: 1},
		)
		addTimestamps(doses)
		doses.AddIndex("idx_doses_child_taken", false, "child, taken_at", "")
		if err := app.Save(doses); err != nil {
			return err
		}

		// ---------------------------------------------------------- screen time
		screen := core.NewBaseCollection("screen_time")
		setRules(screen, signedIn, ownEntry)
		screen.Fields.Add(
			&core.RelationField{Name: "child", Required: true, CollectionId: children.Id, MaxSelect: 1, CascadeDelete: true},
			&core.DateField{Name: "started_at", Required: true},
			&core.NumberField{Name: "minutes", Required: true, Min: types.Pointer(1.0)},
			&core.SelectField{Name: "device", MaxSelect: 1, Values: []string{"tv", "tablet", "phone", "videogame", "computer"}},
			&core.TextField{Name: "notes", Max: 2000},
			&core.RelationField{Name: "logged_by", CollectionId: users.Id, MaxSelect: 1},
		)
		addTimestamps(screen)
		if err := app.Save(screen); err != nil {
			return err
		}

		// ---------------------------------------------------------- appointments
		appts := core.NewBaseCollection("appointments")
		setRules(appts, signedIn, ownEntry)
		appts.Fields.Add(
			&core.RelationField{Name: "child", Required: true, CollectionId: children.Id, MaxSelect: 1, CascadeDelete: true},
			&core.DateField{Name: "date", Required: true},
			&core.SelectField{Name: "status", Required: true, MaxSelect: 1, Values: []string{"scheduled", "done", "cancelled"}},
			&core.TextField{Name: "doctor", Max: 200},
			&core.TextField{Name: "specialty", Max: 200},
			&core.TextField{Name: "place", Max: 300},
			&core.TextField{Name: "reason", Max: 2000},
			&core.TextField{Name: "outcome", Max: 5000},
			&core.FileField{Name: "files", MaxSelect: 10, MaxSize: 50 << 20, Protected: true,
				MimeTypes: []string{"application/pdf", "image/jpeg", "image/png", "image/heic", "image/heif", "image/webp"}},
			&core.RelationField{Name: "logged_by", CollectionId: users.Id, MaxSelect: 1},
		)
		addTimestamps(appts)
		if err := app.Save(appts); err != nil {
			return err
		}

		return nil
	}, func(app core.App) error {
		for _, name := range []string{"appointments", "screen_time", "doses", "medications", "events", "children"} {
			c, err := app.FindCollectionByNameOrId(name)
			if err != nil {
				continue
			}
			if err := app.Delete(c); err != nil {
				return err
			}
		}
		return nil
	})
}

func setRules(c *core.Collection, writeRule, deleteRule string) {
	c.ListRule = types.Pointer(signedIn)
	c.ViewRule = types.Pointer(signedIn)
	c.CreateRule = types.Pointer(writeRule)
	c.UpdateRule = types.Pointer(signedIn)
	c.DeleteRule = types.Pointer(deleteRule)
}

func addTimestamps(c *core.Collection) {
	c.Fields.Add(
		&core.AutodateField{Name: "created", OnCreate: true},
		&core.AutodateField{Name: "updated", OnCreate: true, OnUpdate: true},
	)
}
