# Dynamic Desk

> **An all-in-one operations workspace for Dynamic BPO** — combining the structured precision of spreadsheets with the flexibility of Notion to manage 150+ cold email accounts, lead pipelines, spam-guarded templates, social media scheduling, and internal SOPs.

![Next.js](https://img.shields.io/badge/Next.js-15_App_Router-000000?style=flat-square&logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4_Dark_UI-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL_%2B_RLS-3ECF8E?style=flat-square&logo=supabase&logoColor=white)
![Security](https://img.shields.io/badge/Encryption-AES--256--GCM-6366F1?style=flat-square)

---

## System Architecture

Dynamic Desk uses a **zero-trust, server-enforced architecture** where authentication, credential encryption, and database isolation are handled at the boundary before any workspace data reaches the client.

```mermaid
flowchart LR
    User["Desktop & Mobile Browser"] -->|"HTTPS + Session Cookie"| MW["Next.js Middleware<br/>(Supabase Auth Guard)"]
    MW -->|"Unauthenticated"| Login["/login"]
    MW -->|"Authenticated"| App["App Router Pages & Client UI<br/>(/, /emails, /leads, /templates, /social, /notes)"]

    App -->|"Credential Write / Reveal"| API["Next.js Route Handlers<br/>(/api/emails, /api/batches, /api/search, /api/seed)"]
    API -->|"AES-256-GCM Encrypt/Decrypt<br/>(ENCRYPTION_KEY)"| Crypto["Server Crypto Utility<br/>(src/lib/crypto.ts)"]
    API -->|"Scoped User Session"| DB[("Supabase PostgreSQL<br/>9 Tables + Row Level Security")]
    App -->|"Direct Authenticated Queries"| DB
```

### Security Model

- **Route & API Protection:** `src/middleware.ts` validates the Supabase session on every request; unauthenticated requests are redirected to `/login` (or return `401 Unauthorized` for `/api/*`).
- **Row Level Security (RLS):** All 9 PostgreSQL tables enforce `auth.uid() = user_id` policies for `SELECT`, `INSERT`, `UPDATE`, and `DELETE`.
- **Encrypted Credential Vault:** Email passwords and app passwords are encrypted server-side with **AES-256-GCM** (`iv:authTag:ciphertext`) before persistence. List endpoints never return plaintext secrets—credentials are decrypted on demand only via `GET /api/emails/[id]/reveal`.

---

## Core Modules

| Module | Route | Key Capabilities |
| :--- | :--- | :--- |
| **Command Center** | `/` | Live daily capacity KPIs, warm-up & bounce alerts, due follow-ups, weekly social schedule, 7-day Recharts velocity chart, and one-click demo data seeding. |
| **Email Vault & Health Tracker** | `/emails` | Auto-grouped **10-account color-coded batches** with per-batch daily usage counters, highlighted email IDs, masked credentials with reveal/copy, ramp-up daily cap protection, `+1`/`-1` counters, one-click Bounce Quarantine & Disable locks, and CSV Import/Export. |
| **Lead & Email Collector** | `/leads` | Target company & email tracking, real-time duplicate email prevention, auto `+3 day` follow-up scheduling when marked `Sent`, and CSV Import/Export. |
| **Template Vault & Spam Guard** | `/templates` | `{{variable}}` fill-and-copy modal, live spam-word & formatting risk scanner (`Low` / `Medium` / `High`), and copy fatigue warnings backed by `template_usage_logs`. |
| **Social Planner & Calendar** | `/social` | Weekly Post Bank (Kanban & List views), one-click Caption + Hashtags copy, and a monthly Holiday/Event calendar (responsive agenda list on mobile). |
| **Notion-Style Notes** | `/notes` | Categorized & pinned Markdown knowledge base (`SOP`, `Instructions`, `Meeting Notes`, `Quick Drafts`) with live preview toggle and debounced auto-save. |
| **Global Command Palette** | `Ctrl + K` / `Cmd + K` | Instant server-backed search across email accounts, leads, templates, and notes. |

---

## Database Schema

All tables, constraints, indexes, triggers, and RLS policies are defined in [`supabase/schema.sql`](./supabase/schema.sql):

- `email_batches` — Color-coded groups of 10 outreach accounts
- `email_accounts` — Sender profiles, encrypted credentials, warm-up stages, health status, and daily caps
- `email_health_logs` — Audit trail for daily sends, decrements, bounces, and status changes
- `leads` — Scraped/hunted prospects with unique per-user email constraint and follow-up dates
- `email_templates` — Reusable outreach copy with last-used timestamps
- `template_usage_logs` — Daily and 7-day template usage tracking for fatigue detection
- `social_posts` — Multi-platform social pipeline (`Idea` → `Design Ready` → `Caption Ready` → `Scheduled` → `Posted`)
- `calendar_events` — Holidays, special days, and campaign reminders
- `notes` — Pinned, tagged Markdown notes

---

## Project Structure

```text
├── supabase/
│   └── schema.sql                 # Complete PostgreSQL schema, indexes & RLS policies
├── src/
│   ├── app/
│   │   ├── (dashboard)/           # Authenticated workspace routes
│   │   │   ├── page.tsx           # Overview Dashboard
│   │   │   ├── emails/page.tsx    # Email Vault & Health Tracker
│   │   │   ├── leads/page.tsx     # Lead Collector
│   │   │   ├── templates/page.tsx # Template Vault & Spam Guard
│   │   │   ├── social/page.tsx    # Social Planner & Calendar
│   │   │   └── notes/page.tsx     # Notion-Style Notes
│   │   ├── api/                   # Route Handlers (emails, batches, reveal, search, seed)
│   │   ├── auth/callback/         # Supabase Auth callback
│   │   └── login/page.tsx         # Email/password authentication UI
│   ├── components/                # Modular UI primitives, AppShell, CommandPalette & module clients
│   ├── lib/
│   │   ├── crypto.ts              # AES-256-GCM encryption/decryption utility
│   │   ├── utils.ts               # Spam analyzer, variable parser, CSV helpers
│   │   └── supabase/              # Browser, server, and middleware clients
│   ├── middleware.ts              # Global auth session guard
│   └── types/database.ts          # Strict TypeScript domain models
├── .env.example                   # Environment variable template
└── package.json
```

---

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Provision Supabase

1. Create a project in [Supabase](https://supabase.com).
2. Open **SQL Editor** and execute [`supabase/schema.sql`](./supabase/schema.sql).
3. Ensure **Authentication → Providers → Email** is enabled.

### 3. Configure Environment Variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Set the required variables:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-publishable-or-anon-key
ENCRYPTION_KEY=your-64-character-hex-key
```

Generate a secure `ENCRYPTION_KEY`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 4. Run Locally

```bash
npm run dev
```

Visit [http://localhost:3000/login](http://localhost:3000/login), create an account, and click **Load Demo Data** on the Overview Dashboard to explore all modules with sample data.

---

## Deployment (Vercel)

1. Push this repository to GitHub (`.env.local` is gitignored).
2. Import the repository into [Vercel](https://vercel.com).
3. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `ENCRYPTION_KEY` under **Project Settings → Environment Variables**.
4. Deploy.
