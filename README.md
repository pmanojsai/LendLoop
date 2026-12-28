# LendLoop

> *Borrow what you need. Lend what you don’t.*

LendLoop is a minimal, security-first neighborhood tool-lending board built with **Next.js (App Router)**, **TypeScript**, **Clerk**, **Convex**, and **n8n**. Neighbors can browse available tools, request borrow date ranges, approve/decline requests, mark loans returned, and receive automated notifications and daily overdue reminders via hardened n8n workflows.

---

## Key Features

- **Public read-only board (`/`)**: Lists available tools from Convex using strict data minimization (**name and category only** — zero owner IDs, emails, or loan details leave the backend). Includes a **“Sign in to lend or borrow”** button wired to Clerk.
- **Authenticated member workspace (`/dashboard`)**:
  - Browse all tools with availability status and **category filtering**
  - **Trusted Lender** badge support
  - **My listings** — create, edit, and delete only your own listings
  - **My requests** — request date ranges, cancel pending requests, view loan status
  - **Incoming requests** — approve/decline pending requests and mark approved loans as returned
  - **Inline automation activity timeline** *(bonus)* — shows recent events on each loan (e.g., *“Overdue reminder sent (2d overdue) · 2 days ago”*)
- **Admin console (`/admin`)**:
  - View all loans across the platform (with overdue highlighting)
  - Remove any listing
  - Grant or revoke **Trusted Lender** badges
  - Inspect append-only **security & workflow audit logs**
- **Automated workflows with n8n**:
  - **01 Request Notifications**: signed webhook (`Convex → n8n`) on borrow request creation and status changes
  - **02 Overdue Reminders**: daily scheduled workflow (`n8n → Convex`) fetching overdue loans, sending reminders, and writing back status idempotently
  - **03 Error Handler**: captures failed runs and persists signed error reports into Convex `auditLogs`

---

## Architecture

```mermaid
flowchart LR
    U[Browser / Neighbor] -->|HTTPS| N[Next.js App Router + Clerk]
    N -->|JWT via ConvexProviderWithClerk| C[Convex Backend & DB]
    C -->|"POST signed webhook\nHMAC-SHA256 + timestamp"| W1[n8n Workflow 01\nRequest Notifications]
    W2[n8n Workflow 02\nDaily Overdue Reminders] -->|"GET /api/n8n/overdue-loans\nHMAC-SHA256 + timestamp"| C
    W2 -->|"POST /api/n8n/reminder-result\nHMAC + idempotencyKey"| C
    W1 -.->|On error| W3[n8n Workflow 03\nError Handler]
    W2 -.->|On error| W3
    W3 -->|"POST /api/n8n/error-report\nHMAC-SHA256 + timestamp"| C
```

### Repository Structure

```text
lendloop/
├── convex/
│   ├── _generated/              # Committed Convex API & DataModel types (zero-setup typecheck)
│   ├── auth.config.ts           # Clerk JWT issuer config
│   ├── schema.ts                # users, tools, loans, automationEvents, auditLogs, rateLimits
│   ├── lib/
│   │   ├── auth.ts              # requireCurrentUser, requireAdmin, requireOwnerOrAdmin, audit logging
│   │   ├── hmac.ts              # Dual-secret Web Crypto HMAC-SHA256, Svix verifier, replay defense
│   │   ├── logger.ts            # Structured JSON logger with automatic PII/secret redaction
│   │   ├── rateLimit.ts         # Fixed-window transactional rate limiter
│   │   └── validation.ts        # Loan state machine, date/overlap checks, sanitization, email masking
│   ├── users.ts                 # Safe user sync (never allows client role escalation) + admin controls
│   ├── tools.ts                 # Strict public projection + owner/admin CRUD (rate-limited)
│   ├── loans.ts                 # State-machine transitions, overdue query, idempotent event writes, replay
│   ├── notifications.ts         # Outbound signed webhook action with correlation ID & backoff retries
│   ├── http.ts                  # /api/health, signed n8n endpoints, Clerk Svix webhook
│   └── seed.ts                  # Optional demo data + 1 overdue loan for testing
├── n8n/
│   ├── docker-compose.yml       # Local self-hosted n8n with env-injected secrets
│   ├── docker-compose.prod.yml  # Production PostgreSQL-backed n8n with pruning & healthchecks
│   ├── .env.example             # Env var template for n8n
│   ├── workflows/
│   │   ├── 01-request-notifications.json
│   │   ├── 02-overdue-reminders.json
│   │   └── 03-error-handler.json
│   └── scripts/
│       └── test-security.mjs    # Automated live HMAC, replay, and idempotency verification
├── public/tools/                # Custom editorial tool illustrations
├── scripts/
│   └── security-audit.mjs       # Static security & secret-hygiene audit
├── src/
│   ├── proxy.ts                 # Next.js 16 Clerk route guard (/dashboard, /admin)
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx             # Hero + telemetry card + read-only public catalog
│   │   ├── sign-in/[[...sign-in]]/page.tsx
│   │   ├── sign-up/[[...sign-up]]/page.tsx
│   │   ├── dashboard/page.tsx   # My Shed: Browse, My listings, My requests, Incoming requests
│   │   ├── admin/page.tsx       # Operations & Security Console
│   │   ├── api/health/route.ts  # Next.js readiness probe
│   │   ├── error.tsx / not-found.tsx / loading.tsx
│   ├── components/
│   │   ├── ConvexClientProvider.tsx
│   │   ├── Navbar.tsx
│   │   ├── ToolDetailView.tsx   # Split detail + borrow request + confirmation view
│   │   ├── ConfirmDialog.tsx    # Accessible replacement for window.confirm
│   │   ├── Toast.tsx
│   │   ├── TiltCard.tsx / WorkflowDeck3D.tsx
│   │   └── StatusBadges.tsx     # Badges + inline automation timeline
│   └── lib/
│       ├── format.ts
│       └── toolArt.ts
├── Dockerfile                   # Multi-stage non-root standalone production image
└── tests/                       # 31 unit, RBAC/lifecycle, production & n8n contract tests
```

---

## Local Setup

### Prerequisites
- Node.js **20.9+** (developed on v22)
- Free **Clerk** account
- Free **Convex** account
- **Docker Desktop** (recommended for n8n) — or `npx n8n` / n8n Cloud

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Clerk
1. Create a new application in the [Clerk Dashboard](https://dashboard.clerk.com).
2. Under **Configure → Developers → JWT Templates**, create a template named **`convex`** (uses Convex defaults, audience / application ID `convex`).
3. Copy your **Publishable Key**, **Secret Key**, and **Frontend API URL** (`https://<your-instance>.clerk.accounts.dev`).

### 3. Configure Environment Variables
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```
Fill in `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, and leave `NEXT_PUBLIC_CONVEX_URL` for `npx convex dev` to populate.

Generate a shared 32-byte HMAC secret (use the exact same value in Convex and n8n):
```bash
openssl rand -hex 32
```

### 4. Start Convex & Set Backend Secrets
```bash
npx convex dev
```
In a second terminal, configure the Convex deployment variables:
```bash
npx convex env set CLERK_FRONTEND_API_URL https://<your-instance>.clerk.accounts.dev
npx convex env set LENDLOOP_HMAC_SECRET <your_32_byte_hex_secret>
npx convex env set ADMIN_EMAILS your-admin-email@example.com
# Once n8n is running (Step 5), also set:
npx convex env set N8N_REQUEST_WEBHOOK_URL http://localhost:5678/webhook/lendloop-request-events
```
*(Optional)* Seed 6 demo tools and 1 overdue loan so you can test the board and reminders immediately:
```bash
npx convex run seed:seedDemoData
```
*(Optional)* Promote any existing signed-in user to admin strictly from the CLI (never from browser code):
```bash
npx convex run users:setRoleInternal '{"email":"you@example.com","role":"admin"}'
```

### 5. Start n8n & Import Workflows

**Option A — Docker Compose (recommended)**
```bash
cd n8n
cp .env.example .env
# Fill in N8N_ENCRYPTION_KEY, CONVEX_SITE_URL (.convex.site!), and LENDLOOP_HMAC_SECRET
docker compose up -d
```

**Option B — Without Docker (quick local fallback)**
```bash
export NODE_FUNCTION_ALLOW_BUILTIN=crypto
export N8N_BLOCK_ENV_ACCESS_IN_NODE=false
export CONVEX_SITE_URL=https://<your-deployment>.convex.site
export LENDLOOP_HMAC_SECRET=<your_32_byte_hex_secret>
npx n8n
```

Then open `http://localhost:5678`:
1. Import all three JSON files from `n8n/workflows/`.
2. Open **Workflow 01** and **Workflow 02** → **Settings → Error Workflow** → select **`LendLoop - 03 Error Handler`**.
3. Activate the workflows.
4. *(Note)* If Convex Cloud cannot reach `http://localhost:5678`, expose n8n locally via a dev tunnel (e.g., Cloudflare Tunnel or ngrok) or run n8n Cloud, and update `N8N_REQUEST_WEBHOOK_URL`.

### 6. Run Next.js
```bash
npm run dev
```
Visit `http://localhost:3000`.

---

## Environment Variables Reference

| Variable | Where it lives | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `.env.local` (Next.js) | Clerk frontend SDK key |
| `CLERK_SECRET_KEY` | `.env.local` (Next.js) | Clerk server proxy verification |
| `NEXT_PUBLIC_CONVEX_URL` | `.env.local` (Next.js) | Convex WebSocket/API URL (`.convex.cloud`) |
| `CLERK_FRONTEND_API_URL` | Convex env | Clerk JWT issuer domain for `auth.config.ts` |
| `LENDLOOP_HMAC_SECRET` | Convex env & `n8n/.env` | Shared HMAC-SHA256 secret (bidirectional) |
| `N8N_REQUEST_WEBHOOK_URL` | Convex env | Target URL for Workflow 01 webhook |
| `ADMIN_EMAILS` | Convex env | Optional comma-separated allowlist for initial admin role |
| `CONVEX_SITE_URL` | `n8n/.env` | Convex HTTP actions URL (`.convex.site`) |
| `N8N_ENCRYPTION_KEY` | `n8n/.env` | Encrypts n8n credentials at rest |

No secrets are committed to Git or hardcoded inside exported workflow JSON files.

---

## Security & Data-Minimization Decisions

| Area | Decision & Rationale |
| --- | --- |
| **Data minimization (OWASP API3)** | `tools.listPublicAvailable` projects **only** `{ _id, name, category }` on the server. Outbound n8n webhook payloads include masked email hints (`a***e@example.com`) rather than raw PII or full user documents. |
| **Server-side RBAC (OWASP A01)** | Every private query/mutation calls `requireCurrentUser`, `requireOwnerOrAdmin`, or `requireAdmin` inside Convex. UI hiding and `src/proxy.ts` are defense-in-depth only. |
| **No client role escalation** | `users.syncCurrentUser` accepts zero arguments; new accounts always receive `role: "user"` unless explicitly listed in server-side `ADMIN_EMAILS`. Role updates happen only via `internalMutation` (`users:setRoleInternal`). |
| **State machine & integrity** | `loans.transitionLoan` enforces valid transitions (`pending → approved/declined/cancelled`, `approved → returned`), role-specific actions, `endDate > startDate`, max 60-day loan window, self-borrow blocking, and overlapping-date rejection. |
| **Bidirectional HMAC + replay defense** | Both Convex and n8n sign `${timestamp}.${rawBody}` using HMAC-SHA256 (`X-LendLoop-Timestamp`, `X-LendLoop-Signature: sha256=<hex>`), verify against the **raw body before JSON parsing**, enforce a **5-minute replay window**, and use **constant-time comparison**. |
| **Idempotency** | Write-backs carry deterministic keys (e.g. `overdue:<loanId>:<YYYY-MM-DD>`). Convex checks `automationEvents.by_idempotencyKey` transactionally so retries return `200 { deduplicated: true }` without creating duplicate reminders. |
| **Reliability & no silent failures** | Convex outbound webhooks retry transient/5xx failures (3 attempts, exponential backoff) and never retry 4xx auth errors. n8n HTTP nodes enable `retryOnFail` (3 tries), and `03-error-handler.json` reports failures to Convex `auditLogs`. |
| **Security headers & input hygiene** | `next.config.ts` sets `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`. All text inputs are trimmed and length-bounded server-side. |

---

## Verification & Testing

### Unit Tests, n8n Contract Tests & Security Audit (no cloud credentials required)
Tests HMAC signing, tampering rejection, 5-minute replay window, constant-time comparison, loan state machine, date validation, overlap checks, email masking, **cross-system n8n Code-node HMAC contracts**, and static security invariants:
```bash
npm run verify          # runs lint + typecheck + test:unit + audit:security
npm run typecheck       # tsc --noEmit (works out of the box with committed convex/_generated/)
npm run test:unit       # 31 unit, RBAC/lifecycle & n8n workflow contract tests
npm run audit:security  # 14 static security & secret-hygiene checks
```
GitHub Actions (`.github/workflows/ci.yml`) runs `lint`, `typecheck`, `test:unit`, `audit:security`, and `next build` automatically on every push and pull request.

### Live Webhook Security Smoke Test
Verifies missing signature (`401`), wrong HMAC (`401`), expired timestamp (`401`), valid signed GET (`200`), and duplicate idempotent POST (`deduplicated: true`) against your live Convex deployment:
```bash
CONVEX_SITE_URL=https://<your-deployment>.convex.site \
LENDLOOP_HMAC_SECRET=<your_secret> \
npm run test:webhooks
```

Manual `curl` check for missing signature (must return `401`):
```bash
curl -i https://<your-deployment>.convex.site/api/n8n/overdue-loans
```

---

## Production Hardening Built Into This Repo

Beyond the core take-home requirements, LendLoop ships with production-oriented controls:

- **Zero-downtime HMAC key rotation**: `verifySignedRequest()` accepts both `LENDLOOP_HMAC_SECRET` (current) and optional `LENDLOOP_HMAC_SECRET_PREVIOUS` so secrets rotate cleanly without dropping in-flight webhooks.
- **Clerk identity lifecycle webhook (`POST /api/webhooks/clerk`)**: Svix HMAC-SHA256 verified using pure Web Crypto. Handles `user.updated` (profile sync without role escalation) and `user.deleted` (PII scrubbing, Trusted Lender revocation, tool deactivation, pending loan cancellation while keeping audit integrity).
- **Per-user rate limiting**: Transactional fixed-window counters (`rateLimits` table) cap `tools.create` (10/hour) and `loans.requestLoan` (15/hour).
- **Structured JSON logging & tracing**: `convex/lib/logger.ts` emits Datadog/CloudWatch-compatible JSON logs with automatic PII/secret redaction and propagates `X-LendLoop-Correlation-Id`.
- **Dead-letter webhook replay**: Admins can manually replay failed loan webhooks right from `/admin` (`loans.retryLoanWebhook`), recorded in `auditLogs`.
- **Health checks & resilience**: `GET /api/health` on both Next.js (`src/app/api/health/route.ts`) and Convex (`convex/http.ts`), plus Next.js `error.tsx`, `not-found.tsx`, and `loading.tsx` boundaries.
- **Container & header hardening**: Non-root multi-stage [Dockerfile](Dockerfile) (`output: "standalone"`, `HEALTHCHECK`), [n8n/docker-compose.prod.yml](n8n/docker-compose.prod.yml) (PostgreSQL-backed n8n with `no-new-privileges:true`, execution pruning, and healthchecks), plus **CSP** and **HSTS** headers in `next.config.ts`.

### Secret Rotation Runbook (Zero Downtime)
1. Generate a new 32-byte secret: `openssl rand -hex 32`.
2. Move the current secret to `LENDLOOP_HMAC_SECRET_PREVIOUS` in Convex:
   `npx convex env set LENDLOOP_HMAC_SECRET_PREVIOUS <old_secret>`
3. Set the new secret as `LENDLOOP_HMAC_SECRET` in Convex and update `n8n/.env`, then restart n8n (`docker compose -f docker-compose.prod.yml up -d`).
4. After 10 minutes (twice the 5-min replay window), remove `LENDLOOP_HMAC_SECRET_PREVIOUS`.

## What Remains for Full Live Production Deployment

1. **Managed secrets & KMS**: Inject secrets from AWS Secrets Manager / Vault rather than `.env` files, and migrate n8n Code nodes to native credential nodes where supported so `N8N_BLOCK_ENV_ACCESS_IN_NODE=true` can be enabled.
2. **Real notification delivery & consent**: Connect n8n to SES / Postmark / Resend with verified sender domains and user notification preferences.
3. **Observability & paging**: Forward structured JSON logs to **Sentry** / **Datadog** with uptime monitors pointing at both `/api/health` endpoints and alert rules on `n8n.workflow_failed`.
4. **TLS, queue mode & E2E CI**: Place n8n behind a TLS reverse proxy (Caddy/ALB) with Redis queue workers for high throughput, enforce MFA for admin accounts in Clerk, and add Playwright E2E + live Convex staging tests to GitHub Actions.
