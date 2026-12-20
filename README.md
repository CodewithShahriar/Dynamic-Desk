# Dynamic Desk

> **An all-in-one, high-velocity operations workspace** — engineered to combine the structured precision of spreadsheets with the flexibility of a modern knowledge base. Built to manage large-scale outreach infrastructure, high-volume email queues, lead pipelines, spam-guarded copywriting, social media calendars, and internal SOPs from a single dark-mode interface.

![Next.js](https://img.shields.io/badge/Next.js-15_App_Router-000000?style=flat-square&logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4_Dark_UI-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Recharts](https://img.shields.io/badge/Analytics-Recharts-FACC15?style=flat-square)
![Encryption](https://img.shields.io/badge/Vault-AES--256--GCM-10B981?style=flat-square)

---

## Table of Contents

- [System Architecture](#system-architecture)
- [Operational Workflow](#operational-workflow)
- [Core Modules](#core-modules)
- [Outreach Rules & Guardrails](#outreach-rules--guardrails)
- [Security & Privacy Design](#security--privacy-design)
- [Keyboard Shortcuts & UX](#keyboard-shortcuts--ux)
- [Project Structure](#project-structure)
- [Local Development](#local-development)

---

## System Architecture

Dynamic Desk is built on a **modular, edge-guarded App Router architecture** that strictly isolates client presentation, server-side business logic, cryptographic operations, and persistent storage.

```mermaid
flowchart LR
    Client["Desktop & Mobile Browser<br/>(Dark UI · Responsive Cards · Ctrl+K)"] -->|"HTTPS"| Edge["Edge Access Guard<br/>(Session & Route Protection)"]
    Edge -->|"Verified Session"| Pages["Next.js App Router Views<br/>(/, /emails, /hr-emails, /leads, /templates, /social, /notes)"]
    Pages -->|"Optimistic UI & API Calls"| API["Server Route Handlers<br/>(Batching, Rotation, Search, Reset)"]
    API -->|"AES-256-GCM Cipher"| Crypto["Server Crypto Utility<br/>(src/lib/crypto.ts)"]
    API -->|"Scoped Persistence"| Store[("Encrypted Cloud Data Store<br/>Accounts, Leads, Templates, Logs")]
```

### Request & Data Lifecycle

1. **Edge Verification:** Every page load and API call passes through `src/middleware.ts` before rendering or executing server handlers.
2. **Server-Side Rendering & Hydration:** Dashboard views fetch fresh state on the server and hydrate interactive client workspaces with zero client-side secret leakage.
3. **Optimistic Mutations:** High-frequency actions (batch `+1`/`-1` counters, manual quota overrides, inline spreadsheet edits, and copy highlights) update the UI instantaneously while syncing asynchronously with the server.

---

## Operational Workflow

```mermaid
flowchart TD
    A["1. Collect & Import Leads<br/>(/leads & /hr-emails)"] --> B["2. Select Active Batch<br/>(/emails · 10 accounts/batch)"]
    B --> C["3. Pick Cooldown-Safe Copy<br/>(/templates · 21d per-batch lock)"]
    C --> D["4. Log Outreach & Follow-ups<br/>(3d Optional · 7d Mandatory Lock)"]
    D --> E["5. Track Responses & Velocity<br/>(/ · Command Center Analytics)"]
```
---

## Outreach Rules & Guardrails

| Stage / Feature | Daily Cap / Rule | Behavior |
| :--- | :--- | :--- |
| **`New`** | `2 / day` | Shows `+1 Warm` button & `Needs Warm-up` indicator |
| **`Warming`** | `5 / day` | Tracks warm-up sessions (`Warmed: Nx`) |
| **`Ready`** | `10 / day` | Standard active outreach capacity |
| **`Super`** | `15 / day` | High-reputation matured account capacity |
| **`Quarantine`** | `2 / day` | Auto-assigned when marked `Bounced` |
| **`Disabled`** | `0 / day` | Isolated into `Disabled / Locked` section; excluded from capacity |
| **Batch Follow-ups** | `+3d` (Opt) / `+7d` (Mandatory) | Locks new batch sends on due dates until marked `Done` or `Skip` |
| **Template Cooldown** | `21 days` per batch | Prevents repeating the same copy to the same batch within 3 weeks |

---

## Keyboard Shortcuts & UX

- **`Ctrl + K` / `Cmd + K`** — Open Global Command Palette
- **`Esc`** — Close active modal or Command Palette
- **`Enter`** — Confirm manual batch counter input or form submission
- **Mobile-First:** Sticky mobile header, collapsible drawer, bottom navigation bar, and `>= 44px` touch targets on action controls.
- **Customizable Branding:** Rename workspace title, subtitle, and upload a custom icon/favicon from **Workspace Settings** in the sidebar.

---

## Project Structure

```text
├── src/
│   ├── app/
│   │   ├── (dashboard)/           # Protected workspace routes
│   │   │   ├── page.tsx           # Command Center & Analytics
│   │   │   ├── emails/page.tsx    # Email Vault & Health Tracker
│   │   │   ├── hr-emails/page.tsx # HR Email Queue
│   │   │   ├── leads/page.tsx     # Lead Email Spreadsheet
│   │   │   ├── templates/page.tsx # Template Vault & Spam Guard
│   │   │   ├── social/page.tsx    # Social Planner & Calendar
│   │   │   └── notes/page.tsx     # Notes & SOPs
│   │   ├── api/                   # Server Route Handlers
│   │   └── login/page.tsx         # Access Portal
│   ├── components/
│   │   ├── CommandPalette.tsx     # Global Ctrl+K search
│   │   ├── dashboard/             # Overview KPIs & Recharts analytics
│   │   ├── emails/                # Batch vault, rotation & follow-up UI
│   │   ├── hr/                    # High-volume HR email queue
│   │   ├── layout/                # AppShell, sidebar & branding settings
│   │   ├── leads/                 # Date-grouped lead spreadsheet
│   │   ├── notes/                 # Markdown notes & SOP editor
│   │   ├── social/                # Kanban post bank & calendar
│   │   ├── templates/             # 3-col template vault & spam scanner
│   │   └── ui/                    # Reusable dark-mode UI primitives
│   ├── lib/
│   │   ├── batch-cycle.ts         # 3d/7d follow-up cycle calculator
│   │   ├── crypto.ts              # AES-256-GCM encryption/decryption
│   │   └── utils.ts               # Spam scanner, variable & CSV helpers
│   ├── middleware.ts              # Edge request guard
│   └── types/database.ts          # TypeScript domain models
└── package.json
```

---

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser to launch the workspace.
