# Miami-Dade Public Safety Academy (MDPSA)

A full-stack **roleplay** public safety training, examination, certification management, PDF credential generator, and public verification platform engineered for **Cloudflare Pages**, **Cloudflare Pages Functions**, **Cloudflare D1 (SQLite)**, and **Cloudflare R2**.

> **Disclaimer**: All credentials, agencies, and signatories issued by MDPSA are fictional roleplay training documents — **ROLEPLAY – NOT AN OFFICIAL GOVERNMENT CREDENTIAL**.

## Architecture

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide icons, Recharts, `jspdf`, `qrcode`.
- **Backend API**: Shared Web-Standard router in `src/server/router.ts` (PBKDF2-SHA256 password hashing, HMAC-SHA256 JWT tokens, RBAC, parameterized SQL, server-side exam grading, R2 asset handling). Zero Node-only dependencies inside the worker router.
- **Cloudflare Pages Entrypoint**: `functions/api/[[path]].ts` routes `/api/*` directly to `handleApiRequest` using real D1 (`DB`) and R2 (`STORAGE`) bindings.
- **Local Development Adapter**: `server.ts` mounts Vite middleware alongside the exact same API router backed by Node 22 `node:sqlite` (`.data/mdpsa.sqlite`) and a local disk R2 store (`.data/r2`).

## 1. Install Dependencies

```bash
npm install
```

## 2. Run Locally

```bash
npm run dev
```

Visit `http://localhost:3000`. On first boot, the local server automatically applies `migrations/0001_init.sql` and `migrations/0002_seed.sql`.

Run unit tests (verifies aviation exclusion, exam grading, status checks, certificate ID format, RBAC, and validation):

```bash
npm test
```

## 3. Configure Cloudflare Account & Wrangler CLI

```bash
npm install -g wrangler
wrangler login
```

## 4. Create the D1 Database

```bash
wrangler d1 create mdpsa-db
```

Copy the returned `database_id` into `wrangler.toml`:

```toml
[[d1_databases]]
binding = "DB"
database_name = "mdpsa-db"
database_id = "YOUR_D1_DATABASE_ID"
migrations_dir = "migrations"
```

## 5. Apply Database Migrations

Apply schema and seed data to your remote D1 database:

```bash
wrangler d1 execute mdpsa-db --remote --file=./migrations/0001_init.sql
wrangler d1 execute mdpsa-db --remote --file=./migrations/0002_seed.sql
wrangler d1 execute mdpsa-db --remote --file=./migrations/0003_add_fdot_and_certifications.sql
```

(For local Wrangler testing, replace `--remote` with `--local`.)

## 6. Create the R2 Bucket

```bash
wrangler r2 bucket create mdpsa-assets
```

Ensure `wrangler.toml` contains the R2 binding:

```toml
[[r2_buckets]]
binding = "STORAGE"
bucket_name = "mdpsa-assets"
```

## 7. Configure Bindings & Environment Variables

In your **Cloudflare Pages Project → Settings**:

- **Functions → D1 database bindings**: Name = `DB`, Database = `mdpsa-db`
- **Functions → R2 bucket bindings**: Name = `STORAGE`, Bucket = `mdpsa-assets`
- **Environment variables (Secrets)**:
  - `JWT_SECRET` — generate a random 32+ byte secret string
  - `APP_URL` — your production URL (e.g. `https://mdpsa.pages.dev`) for QR verification links
  - `ADMIN_BOOTSTRAP_PASSWORD` *(optional)* — initial Academy Administrator password; when left unset on a fresh install, the Sign In page exposes a one-time **Claim Admin** setup tab that permanently locks once initialized.

Never put secrets inside `VITE_*` frontend variables.

## 8. Build the Production Application

```bash
npm run build
```

Static output is generated in `./dist`.

## 9. Deploy to Cloudflare Pages

### Via GitHub Integration (Recommended)
1. Push this repository to GitHub.
2. Open **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
3. Select the repository and set:
   - **Framework preset**: Vite
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. Attach the `DB` (D1) and `STORAGE` (R2) bindings and `JWT_SECRET` / `APP_URL` variables, then trigger a deployment.

### Via Wrangler CLI
```bash
wrangler pages deploy ./dist --project-name=mdpsa-academy-portal
```

## Included Certification Scope

MDPSA includes 48 non-aviation certifications across MDSO, MPD, MBPD, FHP, MDFRA, FDOT, and Community-Wide tracks. All aviation, aircraft, and ARFF certifications are strictly excluded from both the seed catalog and server-side creation endpoints.
