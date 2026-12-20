# Dynamic Desk

A custom all-in-one workspace built for **Dynamic BPO** — combining the structure of Google Sheets and the flexibility of Notion for managing manual cold email marketing (150+ email accounts) and social media operations.

## Tech Stack

- **Framework:** Next.js 15 (App Router) + TypeScript
- **Styling:** Tailwind CSS v4 (Dark Mode by default, mobile-responsive with bottom nav & cards)
- **Icons & Charts:** Lucide React, Recharts
- **Backend & Auth:** Supabase (PostgreSQL + Supabase Auth + Row Level Security)
- **Security:** Server-side AES-256-GCM encryption for Email Vault passwords & app passwords

## Modules

1. **Overview Dashboard (`/`)** — Live daily sending capacity, warm-up count, bounced/disabled alerts, follow-ups due today, upcoming social schedule, and a 7-day sending velocity chart.
2. **Email Vault & Health Tracker (`/emails`)** — Spreadsheet table & mobile cards for 150+ accounts grouped in color-coded batches of 10, encrypted Password/App Password reveal & copy, ramp-up daily cap protection, `+1`/`-1` counters, one-click Bounce Quarantine & Disable locks, and CSV Import/Export.
3. **Lead & Email Collector (`/leads`)** — Target company & email tracker with instant duplicate detection, `+3 day` auto follow-up scheduling when marked `Sent`, and CSV Import/Export.
4. **Email Template Vault & Spam Guard (`/templates`)** — Variable-ready templates (`{{company_name}}`, `{{first_name}}`) with fill-and-copy modal, live spam-word scanner (`Low`/`Medium`/`High`), and overuse/fatigue warnings via `template_usage_logs`.
5. **Social Media Planner & Holiday Calendar (`/social`)** — Monthly calendar (agenda list on mobile) for holidays/dibosh & scheduled posts, plus a Weekly Post Bank (Kanban & List views) with one-click Caption + Hashtags copy.
6. **Notion-Style Notes (`/notes`)** — Categorized & pinned Markdown notes with live preview toggle and debounced auto-save.
7. **Global Command Palette (`Ctrl + K` / `Cmd + K`)** — Instant search across emails, leads, templates, and notes.

## Setup Instructions

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Supabase

1. Create a new project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** in your Supabase dashboard and run the entire contents of [`supabase/schema.sql`](./supabase/schema.sql).
   - This creates all 9 tables (`email_batches`, `email_accounts`, `email_health_logs`, `leads`, `email_templates`, `template_usage_logs`, `social_posts`, `calendar_events`, `notes`), indexes, triggers, and user-scoped Row Level Security (RLS) policies.
3. In **Authentication → Providers**, ensure **Email** is enabled.

### 3. Environment Variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Fill in:
- `NEXT_PUBLIC_SUPABASE_URL` — Your Supabase Project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Your Supabase `anon` public key
- `ENCRYPTION_KEY` — A 64-character hex string (32 bytes) for AES-256-GCM credential encryption:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 4. Run Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and sign up or sign in at `/login`.
