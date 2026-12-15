# EpiLog

A self-hosted, shared log for a child's epilepsy, built for the whole care team: parents, grandparents, teachers and nannies all log from their phones into one place, and the neurologist gets a clean one-page report.

No ads, no subscriptions, no third-party accounts. It runs on your own server.

## What it logs

- **Seizures**: absences (short, 3 to 5 seconds, with a counter for clusters), crises (longer episodes, with whether they turned into convulsions), myoclonic jerks, auras. Each has time, duration, place, possible triggers, what you saw, recovery, and a **video**.
- **Crisis timer**: one big button. It keeps counting while you film, and warns at 5 minutes.
- **Medicine**: set the schedule and the first dose once. Today's doses appear on the home screen with *Given* / *Missed* buttons.
- **Screen time**, by device.
- **Doctor appointments**, with results and prescriptions attached as PDFs or photos.
- **Doctor report**: 30/90/180/365 days, events per week, seizure-free days, average durations, top triggers, medicine adherence, screen time on seizure days vs other days, and the full event list. Print it or save it as PDF.

Everyone signs in with their own username and password, so every entry shows who logged it. The app works in English and Spanish, in light and dark mode, and installs to the phone's home screen.

## Optional extras

- **SharePoint**: move videos to a SharePoint library and delete them from the server. They still play in the app, and family members never need a Microsoft login. Nightly backups go to SharePoint too.
- **Alerts**: send new crises, or any type you choose, to a webhook such as n8n, then on to Telegram, WhatsApp, email and so on.

## Quick start (Docker)

```bash
git clone https://github.com/<you>/epilog.git && cd epilog
cp .env.example .env          # edit if you want SharePoint or alerts
mkdir -p pb_data && sudo chown 1000:1000 pb_data   # the container runs as user 1000
docker compose up -d --build
```

The app runs on port `8090`. Put it behind a reverse proxy with HTTPS (Pangolin, Caddy, Traefik, nginx). Phones need HTTPS to install the app and use the camera.

### Create the admin and family accounts

```bash
docker compose exec epilog epilog superuser upsert you@example.com 'a-long-password' --dir /app/pb_data
```

Open `https://your-domain/_/`, sign in, and open the **users** collection. Click **New record** for each person and fill in:

- `username`: what they type to sign in (for example `grandma`)
- `name`: what the app shows (for example `Grandma Rosa`)
- `password`

Email is optional. There is no self sign-up: only the admin creates accounts.

Then open `https://your-domain/` on a phone, sign in, add the child, set up the medicines under **More → Medicines**, and use **Share → Add to Home Screen**.

### Pangolin notes

Create a resource that points to `http://<server-ip>:8090`. The app has its own login, so turn off Pangolin's resource authentication for this resource. Otherwise family members have to sign in twice, and the installed app can break.

## SharePoint setup (optional)

1. In **Entra admin center → App registrations → New registration**, name it `EpiLog` with single tenant and no redirect URI.
2. **API permissions → Add → Microsoft Graph → Application permissions → `Sites.ReadWrite.All`**, then **Grant admin consent**.
   For a stricter setup, use `Sites.Selected` instead and grant the app write access to the one site ([how](https://learn.microsoft.com/graph/api/site-post-permissions)).
3. **Certificates & secrets → New client secret**. Copy the value.
4. Create (or choose) a SharePoint site, for example `https://contoso.sharepoint.com/sites/EpiLog`.
5. Fill in `.env`:

   ```
   SP_TENANT_ID=<Directory (tenant) ID>
   SP_CLIENT_ID=<Application (client) ID>
   SP_CLIENT_SECRET=<secret value>
   SP_SITE_URL=contoso.sharepoint.com/sites/EpiLog
   SP_FOLDER=EpiLog
   ```

6. Run `docker compose up -d`. Then check the logs with `docker compose logs epilog | grep SharePoint` and look for `SharePoint connection OK`.

How the videos move: every 15 minutes the server uploads any video older than `EPILOG_VIDEO_OFFLOAD_DAYS` (default 0) to `EpiLog/videos/<year-month>/`, checks the size, and deletes the local copy. When someone taps **Play video**, the server asks SharePoint for a short-lived link. Deleting an entry also deletes its video, which goes to the site's recycle bin.

## Backups

Every night (`EPILOG_BACKUP_CRON`, in UTC) the server makes a full backup zip of the database plus any files still on the server. With SharePoint configured, it uploads the zip to `EpiLog/backups/` and removes the local copy. Otherwise the zip stays in `pb_data/backups/`. The newest `EPILOG_BACKUP_KEEP` backups are kept.

To restore: in the dashboard `/_/` go to **Settings → Backups**, upload the zip, and click restore.

## Alerts with n8n (optional)

Set `ALERT_WEBHOOK_URL` to an n8n **Webhook** node URL (POST). Each matching new entry is sent as:

```json
{
  "id": "…", "type": "crisis", "convulsed": true, "child": "…", "started_at": "2026-12-10 21:04:00.000Z",
  "duration_sec": 95, "count": 1, "location": "school", "triggers": ["poor_sleep"],
  "description": "…", "logged_by": "Grandma Rosa", "link": "https://your-domain/#/entry/events/…"
}
```

If you set `ALERT_WEBHOOK_SECRET`, the request carries an `X-EpiLog-Secret` header that you can check in n8n.

## Privacy

- All data stays on your server, plus your SharePoint if you turn it on.
- Videos and attachments are protected files: they can only be opened with a signed-in session.
- Every signed-in account can see and edit all entries. Only the person who logged an entry can delete it (the admin can always clean up in `/_/`).
- The app sends nothing to anyone else. It has no analytics and no external fonts or scripts.

## Development

```bash
go run . serve          # http://127.0.0.1:8090, data in ./pb_data
```

- Backend: [PocketBase](https://pocketbase.io) used as a Go framework (`main.go`, `migrations/`, `videos.go`, `backups.go`, `alerts.go`, `internal/sharepoint/`).
- Phone app: plain HTML, CSS and JavaScript in `web/`, embedded in the binary, with no build step. Translations are in `web/assets/i18n.js`.

## Disclaimer

EpiLog is a diary, not a medical device. It does not detect seizures or give medical advice. Always follow your child's seizure action plan and your doctor's instructions.

## License

MIT
