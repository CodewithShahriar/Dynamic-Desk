# Dynamic Desk

> **An all-in-one operations workspace** — combining the structured precision of spreadsheets with the flexibility of a modern knowledge base to manage outreach accounts, lead pipelines, spam-guarded templates, social media scheduling, and internal SOPs.

![Next.js](https://img.shields.io/badge/Next.js-15_App_Router-000000?style=flat-square&logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4_Dark_UI-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)

---

## Core Modules

| Module | Route | Key Capabilities |
| :--- | :--- | :--- |
| **Command Center** | `/` | Daily capacity KPIs, warm-up & bounce alerts, due follow-ups, 7-day sending velocity, email collection, and productivity analytics. |
| **Email Vault & Health Tracker** | `/emails` | Auto-grouped 10-account color-coded batches with batch daily usage counters, smart rotation, 3d/7d follow-up locks, masked credentials, drag-and-drop batching, and CSV Import/Export. |
| **HR Email Queue** | `/hr-emails` | High-volume `.txt` / `.csv` email queue with pagination, 12-hour copy highlight, and date checkpoint tracking. |
| **Lead Email Spreadsheet** | `/leads` | Direct spreadsheet paste from Excel/Sheets, date-wise grouping, duplicate prevention, 1-click copy, and `.txt` / `.csv` export. |
| **Template Vault & Spam Guard** | `/templates` | `Normal Email` & `Follow-up` templates with `{{variable}}` fill modal, live spam-word scanner, and 21-day per-batch cooldown tracking. |
| **Social Planner & Calendar** | `/social` | Weekly Post Bank (Kanban & List views), one-click Caption + Hashtags copy, and a monthly Holiday/Event calendar. |
| **Notes & SOPs** | `/notes` | Categorized & pinned Markdown knowledge base with live preview toggle and debounced auto-save. |
| **Global Command Palette** | `Ctrl + K` / `Cmd + K` | Instant workspace-wide search across accounts, leads, templates, and notes. |

---

## Local Development

```bash
npm install
npm run dev
```
