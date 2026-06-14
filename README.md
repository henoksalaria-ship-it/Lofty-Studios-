# Lofty Studios Creative Operations Suite v1.0

A production-ready creative agency operating system for social media teams, marketing agencies, creators and brand managers.

## Core modules

- **Studio Overview** — revenue, production spend, net position, tax/VAT, unpaid bills, active team and date-frame dashboard.
- **Finance Ledger** — income, expenses, transfers, categories and statement imports.
- **Accounts & Cashflow** — cash/bank account tracking and safe CSV/statement import workflows.
- **Bills & Retainers** — utilities, retainers, insurance and payment reminders.
- **Brand Pipeline** — lead-to-campaign CRM with weighted revenue forecast.
- **Campaign Studio** — campaign/project boards, planning stations, budgets, strategy briefs and milestones.
- **Strategy Assistant** — ChatGPT/OpenAI planning support form with approval gate.
- **Production Calendar** — local schedule plus Google Calendar sync for approved plans.
- **Studio Settings** — owner-controlled team roles, integrations and business defaults.

## Production integrations

The app keeps Google sign-in removed for application access. Authentication is email/password only.

Optional production integrations:

- OpenAI / ChatGPT planning through server-side `OPENAI_API_KEY` or Owner/Admin integration setup.
- Google Calendar OAuth connection from **Studio Settings → Integrations**.
- Approved ChatGPT plans create campaign records, tasks, milestones, scheduled items and Google Calendar events when sync is enabled.

Bank, Telebirr and POS direct API integrations are intentionally not included. Financial tracking uses manual entry and local CSV/statement imports.

## Quick start

```bash
npm install
cp .env.example .env
npm run dev
```

## Production build

```bash
npm run build
```

The production build was verified for this package.

## Environment variables

See `.env.example` and `docs/deployment.md`.

Required:

```text
VITE_SUPABASE_URL
VITE_SUPABASE_PUBLISHABLE_KEY
SUPABASE_URL
SUPABASE_PUBLISHABLE_KEY
SUPABASE_SERVICE_ROLE_KEY
```

Optional/required for integrations:

```text
OPENAI_API_KEY
OPENAI_MODEL
GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET
GOOGLE_REDIRECT_URI
```

## Database

Apply all Supabase migrations in `supabase/migrations` in timestamp order before deploying.

## Git deployment checklist

1. Create a new GitHub repository.
2. Push this source package.
3. Add environment variables to your deployment platform.
4. Apply Supabase migrations.
5. Run `npm run build` in CI/deployment.
6. Sign in as the first account to become Studio Owner.
7. Connect OpenAI and Google Calendar in Studio Settings → Integrations.
