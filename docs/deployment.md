# Lofty Studios Creative Operations Suite v1.0 deployment runbook

This runbook covers the production release with email/password auth, owner-managed roles, ChatGPT/OpenAI planning, and Google Calendar sync for confirmed plans. Bank, Telebirr and POS direct API integrations remain removed; financial data entry uses manual entries and CSV/statement imports.

## 1. Application deployment

Configure these values in the web deployment platform before building:

```text
VITE_SUPABASE_URL
VITE_SUPABASE_PUBLISHABLE_KEY
SUPABASE_URL
SUPABASE_PUBLISHABLE_KEY
SUPABASE_SERVICE_ROLE_KEY
```

Optional but recommended for ChatGPT/OpenAI planning:

```text
OPENAI_API_KEY
OPENAI_MODEL=gpt-4.1
```

Required for Google Calendar sync:

```text
GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET
GOOGLE_REDIRECT_URI=https://your-lofty-studios-domain.com/settings
```

The build command is:

```bash
npm install
npm run build
```

## 2. Supabase schema

Apply all migrations in `supabase/migrations` in timestamp order. The v1.0 integration migration adds:

- `integration_connections` for server-side OpenAI and Google Calendar secrets.
- Google Calendar sync columns on `scheduled_items`.
- provider/model/approval metadata on `ai_plans`.

## 3. Google Calendar OAuth setup

1. In Google Cloud Console, create/select a project.
2. Enable the Google Calendar API.
3. Create an OAuth Client ID using the Web Application type.
4. Add the deployed `/settings` URL as an authorized redirect URI.
5. Add the Client ID, Client Secret and redirect URI to the deployment environment.
6. In Lofty Studios, sign in as Owner/Admin, open Settings → Integrations → Google Calendar, then connect the Google account.

Lofty Studios requests Calendar Events access and offline access so confirmed plans can sync even after the user leaves the app.

## 4. ChatGPT/OpenAI setup

Preferred production setup is `OPENAI_API_KEY` in the server environment. Owners/Admins can also connect a key inside Settings → Integrations. The key is saved server-side and never stored in browser local storage.

The Strategy Assistant sends the project support form to OpenAI, expects structured JSON, lets the user review the plan, and only creates records after approval.

## 5. Business flow verification

Before launch, confirm the core flows below:

- Email sign-up/sign-in works without Google sign-in.
- Users without assigned roles see the pending access screen.
- Owner can grant and remove roles.
- Settings → Integrations shows ChatGPT and Google Calendar status.
- OpenAI plan generation works when `OPENAI_API_KEY` or an in-app key is configured.
- Approved AI plans create a project, tasks, milestones and scheduled items.
- If Google Calendar is connected and auto-sync is enabled, approved plan schedule items create Google Calendar events.
- Manual income and expense transactions save correctly.
- Statement imports work from local files only.

## 6. Security gate

Promote the release only after these checks pass:

- GitHub Actions application build succeeds.
- Supabase migrations apply successfully in staging.
- Row-level security protects finance, project and role records.
- Google/OpenAI secrets are only available to server functions.
- No provider secrets are committed to Git.
- Bank, Telebirr and POS direct credentials are still not requested by the app.
