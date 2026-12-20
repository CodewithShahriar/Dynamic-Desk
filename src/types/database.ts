export type WarmupStage = "New" | "Warming" | "Ready" | "Quarantine";
export type HealthStatus = "Active" | "Bounced" | "Disabled";
export type LeadStatus = "Pending" | "Sent" | "Replied" | "Bounced" | "Do Not Contact";
export type SocialPlatform = "LinkedIn" | "Facebook" | "Instagram" | "X";
export type SocialPostStatus = "Idea" | "Design Ready" | "Caption Ready" | "Scheduled" | "Posted";
export type CalendarEventType = "Holiday" | "Special Day" | "Campaign" | "Reminder";

export interface EmailBatch {
  id: string;
  user_id: string;
  name: string;
  batch_number: number;
  color: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface EmailAccount {
  id: string;
  user_id: string;
  batch_id: string | null;
  name: string;
  email_address: string;
  password_encrypted: string;
  app_password_encrypted: string;
  master_forwarded: boolean;
  warmup_stage: WarmupStage;
  health_status: HealthStatus;
  account_created_date: string;
  daily_cap: number;
  sent_today: number;
  last_sent_date: string;
  bounce_count: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface EmailAccountView extends Omit<EmailAccount, "password_encrypted" | "app_password_encrypted"> {
  has_password: boolean;
  has_app_password: boolean;
}

export interface EmailHealthLog {
  id: string;
  user_id: string;
  email_account_id: string;
  event_type: "sent" | "decremented" | "bounced" | "disabled" | "reactivated" | "warmup_updated";
  delta: number;
  log_date: string;
  note: string | null;
  created_at: string;
}

export interface Lead {
  id: string;
  user_id: string;
  company_name: string;
  website_url: string | null;
  email_address: string;
  niche: string;
  status: LeadStatus;
  follow_up_date: string | null;
  assigned_email_account_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface EmailTemplate {
  id: string;
  user_id: string;
  title: string;
  category: string;
  subject: string;
  body: string;
  last_used_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TemplateUsageLog {
  id: string;
  user_id: string;
  template_id: string;
  used_at: string;
  used_date: string;
}

export interface EmailTemplateWithUsage extends EmailTemplate {
  usage_today: number;
  usage_last_7_days: number;
}

export interface SocialPost {
  id: string;
  user_id: string;
  title: string;
  platform: SocialPlatform;
  publish_date: string | null;
  caption: string;
  hashtag_group: string;
  design_link: string | null;
  status: SocialPostStatus;
  created_at: string;
  updated_at: string;
}

export interface CalendarEvent {
  id: string;
  user_id: string;
  title: string;
  event_date: string;
  event_type: CalendarEventType;
  color: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Note {
  id: string;
  user_id: string;
  title: string;
  content: string;
  category: string;
  tags: string[];
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
}
