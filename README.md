# Dastoor Marketing & Builders: team dashboard

Role-based dashboard at `/admin`: master plans, inventory, payment plans and bills with PDF output, a CRM (lead inbox,
assignment rules, pipeline, WhatsApp, follow-ups), project and office expenses, investors, reports and an activity log.

- **Towns and high-rises** are added, edited and deleted in **Inventory**. Each can have its own map or floor
  plans, uploaded in **Master plans** as a PDF (every page becomes one plan) or a picture. A unit is added by
  clicking its spot on the plan; that spot is the picture printed on its payment plan.
- **Payment plans** are made for high-rise units. "Any other property" makes the same plan for a plot, a house or
  anything that is not in the inventory, from a rate × area or from a total price.
- **Bills**: bills, invoices, receipts and quotations with free lines, discount, amount received, amount in words.
- **Investors** (owner only): a profile with the money given creates a login at once and shows the login email and
  password to hand over. The investor signs in on the same site and sees only their own account at `/investor`,
  read-only. Construction projects are linked to an investor; **Record sale** on a project works out the profit
  (sale price − everything spent) and splits it 50 / 50 between the investor's account and Dastoor's income. A loss stays with Dastoor.

It runs in two modes:

| Mode | When | Data |
|---|---|---|
| **Demo** | no Supabase keys set | sample data in this browser only (try every button safely) |
| **Live** | `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` set | Supabase: real logins, shared data, live updates, files |

## Run it locally

```bash
npm install
npm run dev          # http://localhost:5173  ·  demo mode unless .env.local has the Supabase keys
npm run build        # production build in dist/
npm run typecheck    # checks the app and the /api functions
```

Demo logins (password `demo123`, owner/manager code `481205`): owner@dastoor.pk, manager@dastoor.pk,
sana@dastoor.pk, admin@dastoor.pk, tariq@dastoor.pk, and the investor investor@dastoor.pk.

## Going live (Supabase + Vercel)

1. **Supabase**: create a project. In **SQL Editor** run all of `supabase/schema.sql`.
2. **Supabase → Authentication → Sign In / Providers → Email**: turn **off** "Allow new users to sign up"
   (staff accounts are created by the owner). In **URL Configuration** set the Site URL to your Vercel address
   and add `https://YOUR-SITE/admin/reset` to the redirect URLs.
3. **Supabase → Authentication → Users → Add user**: your email and a password, tick *Auto confirm*.
   The first user becomes the **owner** automatically.
4. **Vercel**: import the GitHub repository (framework Vite) and add the environment variables from
   `.env.example`. Redeploy.
5. Sign in, open **Settings → Starting data → Load starting data**, then **Settings → Team accounts → Add person**
   for each staff member.

**After updating the app**: run all of `supabase/schema.sql` again in the SQL Editor (it is safe to run any number
of times and keeps the data), then deploy. Until it is run, the owner sees a red note at the top and new towns,
uploaded plans, bills and investors are not saved; everything older keeps working.

## Hosting on Cloudflare (app.dastoormarketing.com)

The site and the `/api` functions run as one Cloudflare Worker (`worker/index.ts`, `wrangler.jsonc`).
The public Supabase settings are in `.env.production`; secrets are set once on the Worker:

```bash
npx wrangler login
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY   # Supabase → Project Settings → API Keys → secret key
npx wrangler secret put CRON_SECRET
npx wrangler secret put LEAD_WEBHOOK_SECRET
npm run deploy                                       # builds and deploys to app.dastoormarketing.com
```

Test locally with `npm run cf:dev` (secrets in `.dev.vars`, which is never committed).

### Lead sources (optional)

- **Website form / Zapier / Make / portals**: `POST https://YOUR-SITE/api/leads` with header
  `x-webhook-secret: <LEAD_WEBHOOK_SECRET>` and JSON `{ "name", "phone", "source", "project", "interest", "budget", "city", "message" }`.
- **Facebook & Instagram lead ads**: in a Meta app add the *Webhooks* product → Page → `leadgen`, callback URL
  `https://YOUR-SITE/api/leads`, verify token = `META_VERIFY_TOKEN`; set `META_PAGE_ACCESS_TOKEN` and `META_APP_SECRET`.
- **Timed rules on the server** (15-minute escalation, 9 am release): call `https://YOUR-SITE/api/cron?secret=<CRON_SECRET>`
  every 5 minutes (e.g. cron-job.org). Without it they still run while an owner or manager has the dashboard open.

### WhatsApp in live mode

**Send** saves the message on the lead and opens WhatsApp (app or WhatsApp Web) with the text ready; payment plans
and plot pictures go as secure 30-day download links. **Log reply** saves what the client answered.
Fully automatic two-way chat needs the WhatsApp Business Cloud API (a later step).

## Where things are

```
api/                       server functions: admin-users (staff accounts), investors (investor logins), leads (webhook), cron (timed rules)
supabase/schema.sql        tables, row-level security per role, investor_portal() for investors, storage bucket, realtime
src/
  main.tsx                 routes ("/" opens "/admin")
  pages/admin/             one file per dashboard screen
  pages/InvestorPortal.tsx what an investor sees after signing in
  store/useStore.ts        all data and actions
  lib/sync.ts              live mode: loads data, saves every change, applies others' changes in real time
  lib/live.ts              live mode sign-in / sign-out / password reset
  lib/rules.ts             assignment rules engine (shared by the app and /api)
  lib/calc.ts              payment plan maths, checked against the existing Shop 237, 335, Apt 920, 1019 and Hills Residences plans
  lib/pdf.ts               branded 2-page payment plan PDF
  lib/billPdf.ts           bill / invoice / receipt / quotation PDF
  lib/maps.ts              uploaded maps and floor plans: reads the PDF pages, stores each as a picture
  lib/investors.ts         investor accounts and the profit split of sold projects
  lib/units.ts             Faisal Hills plots (8,387 read from the real master plan)
  data/seed.ts             demo data, standard rules, price list, tower units
public/masterplan/         master plan image + plot positions
public/docs/               the original payment plans and master plan PDF
```
