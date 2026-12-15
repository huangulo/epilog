package migrations

import (
	"github.com/pocketbase/pocketbase/core"
	m "github.com/pocketbase/pocketbase/migrations"
)

// "convulsion" becomes "crisis" (an episode longer than a typical absence),
// with a yes/no "convulsed" flag for whether it turned into convulsions.
// Existing convulsion entries become crises that convulsed.
func init() {
	m.Register(func(app core.App) error {
		events, err := app.FindCollectionByNameOrId("events")
		if err != nil {
			return err
		}
		typ := events.Fields.GetByName("type").(*core.SelectField)
		typ.Values = []string{"absence", "crisis", "convulsion", "myoclonic", "aura", "other"}
		if events.Fields.GetByName("convulsed") == nil {
			events.Fields.Add(&core.BoolField{Name: "convulsed"})
		}
		if err := app.Save(events); err != nil {
			return err
		}

		if _, err := app.DB().NewQuery("UPDATE events SET type = 'crisis', convulsed = TRUE WHERE type = 'convulsion'").Execute(); err != nil {
			return err
		}

		typ = events.Fields.GetByName("type").(*core.SelectField)
		typ.Values = []string{"absence", "crisis", "myoclonic", "aura", "other"}
		return app.Save(events)
	}, func(app core.App) error {
		events, err := app.FindCollectionByNameOrId("events")
		if err != nil {
			return err
		}
		typ := events.Fields.GetByName("type").(*core.SelectField)
		typ.Values = []string{"absence", "convulsion", "crisis", "myoclonic", "aura", "other"}
		if err := app.Save(events); err != nil {
			return err
		}
		if _, err := app.DB().NewQuery("UPDATE events SET type = 'convulsion' WHERE type = 'crisis'").Execute(); err != nil {
			return err
		}
		typ.Values = []string{"absence", "convulsion", "myoclonic", "aura", "other"}
		events.Fields.RemoveByName("convulsed")
		return app.Save(events)
	})
}
