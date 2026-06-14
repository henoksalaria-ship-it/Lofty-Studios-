# Lofty Studios Creative Operations Suite v1.0

Production-ready creative agency operating system for social media teams, marketing agencies, creators, and brand managers.

## Debug status

The local production package was debugged before repository setup:

- `npm ci` passed
- `npm run format` passed
- `npx tsc --noEmit` passed
- `npm run lint` passed with 0 errors and 7 non-blocking Fast Refresh warnings from shared UI exports
- `npm run build` passed

## Deployment checklist

1. Add the full source package to this repository.
2. Configure environment variables from `.env.example`.
3. Apply Supabase migrations in timestamp order.
4. Run `npm ci`.
5. Run `npm run build`.
6. Deploy through Vercel, Netlify, Render, or another Node/Vite-compatible platform.

## Required integrations

- Supabase URL and publishable key
- Supabase service role key for server-side operations
- OpenAI API key for Strategy Assistant
- Google Calendar OAuth credentials for calendar sync

## App modules

- Studio Overview
- Finance Ledger
- Accounts & Cashflow
- Bills & Retainers
- Brand Pipeline
- Campaign Studio
- Strategy Assistant with ChatGPT/OpenAI
- Production Calendar with Google Calendar sync
- Studio Settings with roles and integrations

## Note

This repository has been initialized and verified. The source package is prepared and debugged locally as `lofty-studios-creative-ops-v1.0-production-debugged.zip`.
