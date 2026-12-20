# CM11 — Cloudflare copy


A standalone copy of CM11 that runs on Cloudflare Workers (the free plan is enough).
It uses no Lovable packages or services. The site stays behind the shared password,
and the PDF template and background image are bundled into the server code
(`src/private/`), so they are only sent after the password is entered.

## What you need

- A free Cloudflare account.
- Node.js 22 or newer (only for option B or to work on the code).

## Option A — deploy from GitHub (no terminal)

1. Put this folder in a GitHub (or GitLab) repository.
2. In the Cloudflare dashboard: **Compute (Workers) → Workers & Pages → Create →
   Import a repository**, and pick the repository.
3. Use these settings:
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
4. Let the first deploy finish. The site shows an error page until step 5 is done.
5. Open the Worker → **Settings → Variables and Secrets → Add**, choose type
   **Secret**, and add both:

   | Name | Value |
   | --- | --- |
   | `SITE_PASSWORD` | The password visitors type to enter the site. |
   | `SESSION_SECRET` | Random text of at least 32 characters, e.g. from `openssl rand -hex 32`. |

   Names must match exactly, in capitals. Press **Deploy** to apply them.

Every push to the repository deploys a new version.

## Option B — deploy from your computer

```sh
npm install
npx wrangler login
npm run deploy
npx wrangler secret put SITE_PASSWORD
npx wrangler secret put SESSION_SECRET
```

## Your own domain

Worker → **Settings → Domains & Routes → Add → Custom domain**. The domain must
use Cloudflare's name servers; Cloudflare then creates the HTTPS certificate itself.
Sign-in only works over `https://`.

## Rename the Worker

Change `"name"` in `wrangler.jsonc`. It becomes `<name>.<your-subdomain>.workers.dev`.

## Work on it locally

Copy `.env.example` to `.env` and to `.dev.vars`, fill in both values, then:

```sh
npm install
npm run dev        # development server on http://localhost:8080
npm run build && npm run preview   # the built Worker, run locally
npm test
```
