# Deploying StockSentry

Three pieces: Postgres, the API (`server/`) and the web app (repo root). Order matters, because each step gives you a value the next one needs.

## 1. Postgres

Create a database on any hosted Postgres (Neon and Supabase both have free tiers; check their current limits and idle behavior). Copy the connection string. It becomes `DATABASE_URL`. Hosted databases need `DATABASE_SSL=true`.

## 2. API (Render)

1. In Render choose New, then Blueprint, and pick this repo. `render.yaml` defines the service.
2. Set the values it asks for:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | the Postgres connection string from step 1 |
| `MODEL_API_KEY` | your Meta model API key |
| `QWEN_API_KEY`, `GEMINI_API_KEY` | optional fallback providers, used in that order if Meta fails |
| `BUILDER_CODE` | your Base Builder Code |
| `FRONTEND_URL` | the web app address from step 3, with no trailing slash |
| `AUTH_ALLOWED_DOMAINS` | the web app host only, for example `stocksentry.vercel.app` (comma separated for several) |

`SESSION_SECRET` is generated for you. The build runs the database migrations, and the API loads the tokenized stock catalog by itself on first start.

3. Check `https://<your-api>/api/v1/health`. It should report the database as connected.

Free Render services sleep when idle, so the first request after a pause is slow. Open the app before a demo or recording.

## 3. Web app (Vercel or Netlify)

Import the repo with the repo root as the project root. The build command is `npm run build` and the output folder is `dist`. `vercel.json` and `netlify.toml` already add the single-page-app rewrite.

Set `VITE_API_URL` = your API address from step 2 (no trailing slash). Optionally set `VITE_WALLETCONNECT_PROJECT_ID` (a free project id from https://cloud.reown.com) to add the WalletConnect QR option to the wallet dialog. Without it, only installed browser wallets are listed. Then go back to step 2 and fill `FRONTEND_URL` and `AUTH_ALLOWED_DOMAINS` with the web app address, and redeploy the API. If wallet sign-in says the domain is not allowed, this is the cause.

## Notes

- No existing data moves with you. Production starts empty: sign in, create a portfolio, run the agents.
- `ALLOW_LEGACY_CLAIM` stays off in production (that is the default).
- Anchoring runs on Base Sepolia. Moving to Base mainnet means deploying the contract yourself from your own wallet after your own review. Do not do that without an independent audit.
- Never put secrets in `VITE_` variables. Everything with that prefix is public in the browser.
