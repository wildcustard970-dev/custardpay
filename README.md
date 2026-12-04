# Custardpay

Custardpay includes a responsive website dashboard and a React Native / Expo mobile app for publisher accounts, ad placements, verified earnings, and payout review requests.

## Run it

1. Install Node.js (LTS) and npm.
2. From this folder, run `npm install`.
3. Start the backend with `npm run server`.
4. Open the website at `http://localhost:3001`.
5. To run the mobile app, start Expo in a separate terminal with `npm start`, then open the project in Expo Go or run `npm run android` / `npm run ios`.
6. Set `EXPO_PUBLIC_API_URL` to the backend URL when the app runs on a physical device.

## Backend configuration

Set these environment variables before exposing the backend:

- `JWT_SECRET`: a long random secret for account sessions.
- `ADMIN_USERNAME`: the administrator username for the separate operations console.
- `ADMIN_PASSWORD`: administrator password of at least 14 characters. Keep it server-side; never enter it into website code.
- `ADMIN_KEY`: optional legacy secret for direct `X-Admin-Key` API clients; the operations console uses username/password sessions instead.
- `IMPRESSION_SECRET`: a secret used to sign server-accepted verified-impression events.
- `PORT`: optional API port (default `3001`).
- `OPENAI_API_KEY`: optional server-side key for the help assistant's OpenAI Responses API and web search.
- `OPENAI_MODEL`: optional model override for the help assistant (default `gpt-6.2-astra`).
- `TRUST_PROXY`: optional trusted proxy hop count or address when hosted behind a reverse proxy; leave unset when directly exposed.

API persistence uses Prisma ORM with SQLite, and API inputs are validated with Zod at the route boundary. On the first switch from the prior SQL.js backend, run `npm run prisma:push` followed by `npm run db:migrate:legacy` before starting the server; the migration imports existing records into `prisma/custardpay-prisma.db` and leaves `publisher-pay.sqlite` untouched as a backup. The migration intentionally refuses to merge into a non-empty Prisma database. Run `npm run prisma:generate` after changing the Prisma schema.
The public [Privacy Notice](website/privacy.html) and [End User Licence Agreement](website/license.html) are drafts for Kenya and should be reviewed by a qualified Kenyan adviser before production use. Website and mobile registration require licence acceptance and privacy-notice acknowledgment; the API records their version and acceptance time. Bump the versions in `src/config/legal.js` whenever the documents materially change.
The separate administrator interface is available at `http://localhost:3001/admin`. Configure `ADMIN_USERNAME` and an `ADMIN_PASSWORD` of at least 14 characters in the server environment (or `.env`) before signing in. The console uses an HTTP-only, same-site session cookie that expires after eight hours; sessions are cleared when the server restarts. Use HTTPS when exposing the console beyond localhost. It supports placement review, payout-request status review, and a support inbox with resolve/reopen actions. Review actions update records only; they do not transfer funds. Support inquiries are saved on the backend and are not emailed automatically.

After signing in, operators are taken to the protected `http://localhost:3001/admin/manage` page; its **Operations** link returns to the review console, and **Publisher website** opens the user-facing site. Administrators can search accounts, inspect publisher profile details, and suspend/reactivate access. Suspension blocks new logins and protected API requests, including existing sessions. The page also manages plain-text publisher announcements; published announcements appear in the signed-in publisher dashboard. Admin views never return password hashes.

The website's account menu includes a profile editor, password-change and security guidance, and a help center. Profile photos are limited to 512 KB and stored with the account in the local database. The help assistant requires `OPENAI_API_KEY`; chat text is sent to OpenAI and can be used for web search. Never put the API key in website code.

## Server reliability

- For automatic restart after a crash and a 512 MB memory restart threshold, run `npm run server:production` (PM2). Use `npm run server:logs` to inspect logs and `npm run server:stop` to stop it. `npm run server` starts Node directly without a supervisor.
- The server drains active requests on `SIGINT`/`SIGTERM`, limits request and socket timeouts, and closes Prisma cleanly. PM2 applies delayed restarts to avoid a rapid crash loop.
- Weekly database maintenance runs Sundays at 03:00 server-local time, and runs on startup if the last successful run was over seven days ago. It checks SQLite integrity, creates a consistent SQLite backup, runs `PRAGMA optimize`, and retains the eight newest backups in `backups/`. Maintenance failures are logged and do not stop the website/API.
- Check `/api/health/live` for process liveness and `/api/health/ready` for database readiness. Configure hosting-platform health checks to use the readiness endpoint.
- Authentication, registration, and assistant routes have request limits. JSON bodies are capped at 1 MB; compression and Helmet security headers are enabled.
- Set `NODE_ENV=production` and serve public traffic through HTTPS. If using a reverse proxy, set `TRUST_PROXY` only to the actual trusted hop count or proxy address range.
- Keep regular, tested backups of `prisma/custardpay-prisma.db` and monitor disk space, memory, and PM2 logs. No process manager can prevent hardware, network, database-disk, or hosting-provider failures; deploy backups and monitoring too.

## Google AdMob setup

The Android AdMob app ID is configured in `app.json`; add your iOS app ID there before building for iOS. Use approved ad-unit IDs from your AdMob account. Native builds require development builds or prebuild/native tooling; Expo Go cannot validate a custom AdMob SDK build.

Impression evidence must come from AdMob server callbacks or another approved server-to-server verification flow. The backend rejects unsigned, duplicate, over-limit, unverified-placement, and unsigned impression events. Banner ad impressions alone should not be trusted for production payouts without a verified reporting feed.

## Manual payout review

Payout requests are submitted to the backend and begin in `pending` status. They can be reviewed in the administrator console. Existing API clients may continue using `X-Admin-Key` when `ADMIN_KEY` is configured:

- `GET /api/admin/payouts`
- `GET /api/admin/placements`
- `GET /api/admin/support`
- `POST /api/admin/placements/:id/review` with `{"status":"verified"}`
- `POST /api/admin/payouts/:id/review` with `{"status":"approved"}`, `{"status":"paid"}`, or `{"status":"rejected"}`
- `POST /api/admin/support/:id/review` with `{"status":"resolved"}` or `{"status":"open"}`

The demo stores no bank or payment-card data and does not transfer money. A production system must collect payout identity and tax details, perform sanctions/fraud checks, and transfer funds through a licensed payout provider.

## Demo behavior

- Authenticated placement creation and payout requests use the local backend.
- Verified placement batches add server-recorded earnings.
- Payout requests remain pending until an administrator reviews them.
- The demo payout minimum is `$25`.
- The app can be configured for Google AdMob, but real AdMob app/ad-unit IDs and native build setup are required.

## Before handling real money

This prototype is not a production ad network. Real operation requires a backend, user accounts, verified impression reporting, fraud prevention, an ad-network integration, and a compliant payout provider. Never trust earnings or payout amounts calculated only on a user's device. Replace demo actions with authenticated server APIs and provider webhooks before launch.
