-- Dynamic Desk - Complete Supabase PostgreSQL Schema
-- Run this in your Supabase SQL Editor to set up tables, enums, indexes, and RLS policies.

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- ============================================================================
-- HELPER FUNCTIONS
-- ============================================================================
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc'::text, now());
  return new;
end;
$$;

-- ============================================================================
-- 1. EMAIL BATCHES (Group 150+ emails into batches of 10 with custom colors)
-- ============================================================================
create table if not exists public.email_batches (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  batch_number integer not null default 1,
  color text not null default '#6366f1', -- Hex color for badge
  description text,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_email_batches_user_id on public.email_batches(user_id);

create trigger set_email_batches_updated_at
  before update on public.email_batches
  for each row execute function public.handle_updated_at();

alter table public.email_batches enable row level security;

create policy "Users can view their own email batches"
  on public.email_batches for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own email batches"
  on public.email_batches for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update their own email batches"
  on public.email_batches for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own email batches"
  on public.email_batches for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 2. EMAIL ACCOUNTS (Email Vault & Health Tracker)
-- ============================================================================
create table if not exists public.email_accounts (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  batch_id uuid references public.email_batches(id) on delete set null,
  name text not null,
  email_address text not null,
  password_encrypted text not null default '',
  app_password_encrypted text not null default '',
  master_forwarded boolean not null default false,
  warmup_stage text not null default 'New'
    check (warmup_stage in ('New', 'Warming', 'Ready', 'Quarantine')),
  health_status text not null default 'Active'
    check (health_status in ('Active', 'Bounced', 'Disabled')),
  account_created_date date not null default current_date,
  daily_cap integer not null default 5 check (daily_cap >= 0),
  sent_today integer not null default 0 check (sent_today >= 0),
  last_sent_date date not null default current_date,
  bounce_count integer not null default 0 check (bounce_count >= 0),
  notes text,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now()),
  unique (user_id, email_address)
);

create index if not exists idx_email_accounts_user_id on public.email_accounts(user_id);
create index if not exists idx_email_accounts_batch_id on public.email_accounts(batch_id);
create index if not exists idx_email_accounts_health on public.email_accounts(user_id, health_status);
create index if not exists idx_email_accounts_warmup on public.email_accounts(user_id, warmup_stage);

create trigger set_email_accounts_updated_at
  before update on public.email_accounts
  for each row execute function public.handle_updated_at();

alter table public.email_accounts enable row level security;

create policy "Users can view their own email accounts"
  on public.email_accounts for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own email accounts"
  on public.email_accounts for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update their own email accounts"
  on public.email_accounts for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own email accounts"
  on public.email_accounts for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 3. EMAIL HEALTH LOGS (Tracks daily sends, bounces, quarantine & status events)
-- ============================================================================
create table if not exists public.email_health_logs (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  email_account_id uuid not null references public.email_accounts(id) on delete cascade,
  event_type text not null
    check (event_type in ('sent', 'decremented', 'bounced', 'disabled', 'reactivated', 'warmup_updated')),
  delta integer not null default 0,
  log_date date not null default current_date,
  note text,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_email_health_logs_user_date on public.email_health_logs(user_id, log_date);
create index if not exists idx_email_health_logs_account on public.email_health_logs(email_account_id);

alter table public.email_health_logs enable row level security;

create policy "Users can view their own email health logs"
  on public.email_health_logs for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own email health logs"
  on public.email_health_logs for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can delete their own email health logs"
  on public.email_health_logs for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 4. LEADS (Lead / Email Collector)
-- ============================================================================
create table if not exists public.leads (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  company_name text not null,
  website_url text,
  email_address text not null,
  niche text not null default 'General',
  status text not null default 'Pending'
    check (status in ('Pending', 'Sent', 'Replied', 'Bounced', 'Do Not Contact')),
  follow_up_date date,
  assigned_email_account_id uuid references public.email_accounts(id) on delete set null,
  notes text,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now()),
  unique (user_id, email_address)
);

create index if not exists idx_leads_user_id on public.leads(user_id);
create index if not exists idx_leads_status on public.leads(user_id, status);
create index if not exists idx_leads_follow_up on public.leads(user_id, follow_up_date);
create index if not exists idx_leads_email on public.leads(user_id, lower(email_address));

create trigger set_leads_updated_at
  before update on public.leads
  for each row execute function public.handle_updated_at();

alter table public.leads enable row level security;

create policy "Users can view their own leads"
  on public.leads for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own leads"
  on public.leads for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update their own leads"
  on public.leads for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own leads"
  on public.leads for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 5. EMAIL TEMPLATES (Email Template Vault & Spam Guard)
-- ============================================================================
create table if not exists public.email_templates (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  category text not null default 'Cold Outreach',
  subject text not null,
  body text not null,
  last_used_at timestamptz,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_email_templates_user_id on public.email_templates(user_id);

create trigger set_email_templates_updated_at
  before update on public.email_templates
  for each row execute function public.handle_updated_at();

alter table public.email_templates enable row level security;

create policy "Users can view their own email templates"
  on public.email_templates for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own email templates"
  on public.email_templates for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update their own email templates"
  on public.email_templates for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own email templates"
  on public.email_templates for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 6. TEMPLATE USAGE LOGS (Fatigue / Overuse Tracking)
-- ============================================================================
create table if not exists public.template_usage_logs (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  template_id uuid not null references public.email_templates(id) on delete cascade,
  used_at timestamptz not null default timezone('utc'::text, now()),
  used_date date not null default current_date
);

create index if not exists idx_template_usage_logs_template_date
  on public.template_usage_logs(template_id, used_date);
create index if not exists idx_template_usage_logs_user_date
  on public.template_usage_logs(user_id, used_date);

alter table public.template_usage_logs enable row level security;

create policy "Users can view their own template usage logs"
  on public.template_usage_logs for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own template usage logs"
  on public.template_usage_logs for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can delete their own template usage logs"
  on public.template_usage_logs for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 7. SOCIAL POSTS (Weekly Post Bank)
-- ============================================================================
create table if not exists public.social_posts (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  platform text not null default 'LinkedIn'
    check (platform in ('LinkedIn', 'Facebook', 'Instagram', 'X')),
  publish_date date,
  caption text not null default '',
  hashtag_group text not null default '',
  design_link text,
  status text not null default 'Idea'
    check (status in ('Idea', 'Design Ready', 'Caption Ready', 'Scheduled', 'Posted')),
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_social_posts_user_id on public.social_posts(user_id);
create index if not exists idx_social_posts_publish_date on public.social_posts(user_id, publish_date);

create trigger set_social_posts_updated_at
  before update on public.social_posts
  for each row execute function public.handle_updated_at();

alter table public.social_posts enable row level security;

create policy "Users can view their own social posts"
  on public.social_posts for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own social posts"
  on public.social_posts for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update their own social posts"
  on public.social_posts for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own social posts"
  on public.social_posts for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 8. CALENDAR EVENTS (Holidays, Dibosh & Special Days)
-- ============================================================================
create table if not exists public.calendar_events (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  event_date date not null,
  event_type text not null default 'Holiday'
    check (event_type in ('Holiday', 'Special Day', 'Campaign', 'Reminder')),
  color text not null default '#f59e0b',
  notes text,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_calendar_events_user_date on public.calendar_events(user_id, event_date);

create trigger set_calendar_events_updated_at
  before update on public.calendar_events
  for each row execute function public.handle_updated_at();

alter table public.calendar_events enable row level security;

create policy "Users can view their own calendar events"
  on public.calendar_events for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own calendar events"
  on public.calendar_events for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update their own calendar events"
  on public.calendar_events for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own calendar events"
  on public.calendar_events for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 9. NOTES (Notion-Style Notes)
-- ============================================================================
create table if not exists public.notes (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default 'Untitled Note',
  content text not null default '',
  category text not null default 'Quick Drafts',
  tags text[] not null default '{}',
  is_pinned boolean not null default false,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_notes_user_id on public.notes(user_id);
create index if not exists idx_notes_pinned on public.notes(user_id, is_pinned);

create trigger set_notes_updated_at
  before update on public.notes
  for each row execute function public.handle_updated_at();

alter table public.notes enable row level security;

create policy "Users can view their own notes"
  on public.notes for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own notes"
  on public.notes for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update their own notes"
  on public.notes for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own notes"
  on public.notes for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 10. SCHEMA & TABLE GRANTS FOR AUTHENTICATED USERS
-- ============================================================================
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
