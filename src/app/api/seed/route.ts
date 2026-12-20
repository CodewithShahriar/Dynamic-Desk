import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { encryptSecret } from "@/lib/crypto";
import { addDaysISO, getTodayISO } from "@/lib/utils";

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const today = getTodayISO();

  // 1. Batches
  const { data: batches, error: batchErr } = await supabase
    .from("email_batches")
    .insert([
      {
        user_id: user.id,
        name: "Batch 1",
        batch_number: 1,
        color: "#6366f1",
        description: "Primary US BPO outreach domains",
      },
      {
        user_id: user.id,
        name: "Batch 2",
        batch_number: 2,
        color: "#10b981",
        description: "New warm-up accounts",
      },
    ])
    .select("*");

  if (batchErr) {
    return NextResponse.json({ error: batchErr.message }, { status: 400 });
  }

  const b1 = batches?.[0]?.id ?? null;
  const b2 = batches?.[1]?.id ?? null;

  // 2. Email Accounts
  const { data: accounts, error: accErr } = await supabase
    .from("email_accounts")
    .insert([
      {
        user_id: user.id,
        batch_id: b1,
        name: "Shahriar Ops",
        email_address: "shahriar@dynamicbpo-outreach.com",
        password_encrypted: encryptSecret("DemoPass#2026"),
        app_password_encrypted: encryptSecret("abcd efgh ijkl mnop"),
        master_forwarded: true,
        warmup_stage: "Ready",
        health_status: "Active",
        account_created_date: addDaysISO(-45, today),
        daily_cap: 25,
        sent_today: 18,
        last_sent_date: today,
        bounce_count: 0,
        notes: "Primary sender for logistics leads",
      },
      {
        user_id: user.id,
        batch_id: b1,
        name: "Ayesha Outreach",
        email_address: "ayesha@dynamicbpo-outreach.com",
        password_encrypted: encryptSecret("DemoPass#2026"),
        app_password_encrypted: encryptSecret("qwer tyui opas dfgh"),
        master_forwarded: true,
        warmup_stage: "Ready",
        health_status: "Active",
        account_created_date: addDaysISO(-40, today),
        daily_cap: 25,
        sent_today: 25,
        last_sent_date: today,
        bounce_count: 0,
        notes: "Cap reached for today",
      },
      {
        user_id: user.id,
        batch_id: b2,
        name: "Rafiq Desk",
        email_address: "rafiq@dynamicbpo-mail.co",
        password_encrypted: encryptSecret("DemoPass#2026"),
        app_password_encrypted: encryptSecret("zxcv bnmj hgfd saqw"),
        master_forwarded: true,
        warmup_stage: "Warming",
        health_status: "Active",
        account_created_date: addDaysISO(-10, today),
        daily_cap: 10,
        sent_today: 4,
        last_sent_date: today,
        bounce_count: 0,
        notes: "Ramp-up week 2",
      },
      {
        user_id: user.id,
        batch_id: b2,
        name: "Nadia Support",
        email_address: "nadia@dynamicbpo-mail.co",
        password_encrypted: encryptSecret("DemoPass#2026"),
        app_password_encrypted: "",
        master_forwarded: false,
        warmup_stage: "New",
        health_status: "Active",
        account_created_date: addDaysISO(-3, today),
        daily_cap: 5,
        sent_today: 2,
        last_sent_date: today,
        bounce_count: 0,
        notes: "Needs master forwarding setup",
      },
      {
        user_id: user.id,
        batch_id: b1,
        name: "Karim Legacy",
        email_address: "karim@dynamicbpo-old.com",
        password_encrypted: encryptSecret("DemoPass#2026"),
        app_password_encrypted: "",
        master_forwarded: true,
        warmup_stage: "Quarantine",
        health_status: "Bounced",
        account_created_date: addDaysISO(-60, today),
        daily_cap: 5,
        sent_today: 0,
        last_sent_date: today,
        bounce_count: 3,
        notes: "Quarantined after 3 bounces",
      },
    ])
    .select("*");

  if (accErr) {
    return NextResponse.json({ error: accErr.message }, { status: 400 });
  }

  const firstAccId = accounts?.[0]?.id ?? null;

  // 3. Email Health Logs (last 5 days for Overview chart)
  if (firstAccId) {
    await supabase.from("email_health_logs").insert([
      { user_id: user.id, email_account_id: firstAccId, event_type: "sent", delta: 28, log_date: addDaysISO(-4, today), note: "Demo batch" },
      { user_id: user.id, email_account_id: firstAccId, event_type: "sent", delta: 35, log_date: addDaysISO(-3, today), note: "Demo batch" },
      { user_id: user.id, email_account_id: firstAccId, event_type: "sent", delta: 41, log_date: addDaysISO(-2, today), note: "Demo batch" },
      { user_id: user.id, email_account_id: firstAccId, event_type: "bounced", delta: 1, log_date: addDaysISO(-2, today), note: "Demo bounce" },
      { user_id: user.id, email_account_id: firstAccId, event_type: "sent", delta: 44, log_date: addDaysISO(-1, today), note: "Demo batch" },
      { user_id: user.id, email_account_id: firstAccId, event_type: "sent", delta: 49, log_date: today, note: "Today sends" },
    ]);
  }

  // 4. Leads
  await supabase.from("leads").insert([
    {
      user_id: user.id,
      company_name: "Apex Freight Solutions",
      website_url: "https://apexfreight.example.com",
      email_address: "ops@apexfreight.example.com",
      niche: "Logistics",
      status: "Sent",
      follow_up_date: today,
      assigned_email_account_id: firstAccId,
      notes: "Follow-up due today",
    },
    {
      user_id: user.id,
      company_name: "BrightCart E-Commerce",
      website_url: "https://brightcart.example.com",
      email_address: "support@brightcart.example.com",
      niche: "E-commerce",
      status: "Replied",
      follow_up_date: null,
      assigned_email_account_id: firstAccId,
      notes: "Interested in 24/7 live chat BPO",
    },
    {
      user_id: user.id,
      company_name: "CloudMed Billing",
      website_url: "https://cloudmed.example.com",
      email_address: "hello@cloudmed.example.com",
      niche: "Healthcare",
      status: "Pending",
      follow_up_date: null,
      assigned_email_account_id: firstAccId,
      notes: "Ready for batch 1 outreach",
    },
    {
      user_id: user.id,
      company_name: "NorthStar SaaS",
      website_url: "https://northstarsaas.example.com",
      email_address: "founders@northstarsaas.example.com",
      niche: "SaaS",
      status: "Sent",
      follow_up_date: addDaysISO(3, today),
      assigned_email_account_id: firstAccId,
      notes: "Auto +3d follow-up set",
    },
  ]);

  // 5. Email Templates
  const { data: templates } = await supabase
    .from("email_templates")
    .insert([
      {
        user_id: user.id,
        title: "Logistics Back-Office Intro",
        category: "Cold Outreach",
        subject: "Quick question about {{company_name}}'s dispatch & support",
        body: "Hi {{first_name}},\n\nI noticed {{company_name}} is expanding its freight operations. At Dynamic BPO, we help logistics teams handle 24/7 carrier check-ins and back-office admin at a fraction of in-house cost.\n\nWould you be open to a brief 10-minute chat this week?\n\nBest,\nShahriar",
        last_used_at: new Date().toISOString(),
      },
      {
        user_id: user.id,
        title: "3-Day Gentle Follow-up",
        category: "Follow-up",
        subject: "Re: {{company_name}} support team",
        body: "Hi {{first_name}},\n\nJust floating this back to the top of your inbox in case it got buried. Happy to share how we onboarded a similar team in 7 days.\n\nBest,\nShahriar",
        last_used_at: new Date().toISOString(),
      },
      {
        user_id: user.id,
        title: "High-Risk Spam Example (Test)",
        category: "Test",
        subject: "URGENT: 100% FREE Guaranteed Offer Act Now!",
        body: "FREE trial with GUARANTEED ROI! ACT NOW before this limited time deal expires!!",
        last_used_at: null,
      },
    ])
    .select("*");

  if (templates?.[0]?.id) {
    await supabase.from("template_usage_logs").insert([
      { user_id: user.id, template_id: templates[0].id, used_date: today },
      { user_id: user.id, template_id: templates[0].id, used_date: addDaysISO(-1, today) },
    ]);
  }

  // 6. Social Posts & Calendar Events
  await supabase.from("social_posts").insert([
    {
      user_id: user.id,
      title: "Why Outsourcing Scales E-Commerce CX",
      platform: "LinkedIn",
      publish_date: addDaysISO(2, today),
      caption: "Scaling customer support during peak season doesn't have to break your budget. Here is how Dynamic BPO builds dedicated 24/7 teams in 7 days.",
      hashtag_group: "#DynamicBPO #CustomerExperience #Outsourcing #Ecommerce",
      design_link: "https://www.canva.com/",
      status: "Scheduled",
    },
    {
      user_id: user.id,
      title: "Behind the Scenes: Night Shift Ops",
      platform: "Facebook",
      publish_date: addDaysISO(4, today),
      caption: "Meet the dedicated night-shift specialists keeping US & UK client operations running smoothly while they sleep.",
      hashtag_group: "#DynamicBPO #TeamCulture #BPO",
      design_link: null,
      status: "Caption Ready",
    },
    {
      user_id: user.id,
      title: "3 Cold Email Deliverability Tips",
      platform: "X",
      publish_date: addDaysISO(5, today),
      caption: "1. Warm up new domains for 14 days.\n2. Cap daily sends at 20-25/inbox.\n3. Rotate templates to avoid copy fatigue.",
      hashtag_group: "#ColdEmail #B2B",
      design_link: null,
      status: "Idea",
    },
  ]);

  await supabase.from("calendar_events").insert([
    {
      user_id: user.id,
      title: "Weekly BPO Outreach Review",
      event_date: addDaysISO(1, today),
      event_type: "Campaign",
      color: "#6366f1",
      notes: "Audit bounce rates across Batch 1 & 2",
    },
    {
      user_id: user.id,
      title: "Special Campaign Day",
      event_date: addDaysISO(3, today),
      event_type: "Special Day",
      color: "#f59e0b",
      notes: "Publish LinkedIn + Facebook graphics",
    },
  ]);

  // 7. Notion-Style Notes
  await supabase.from("notes").insert([
    {
      user_id: user.id,
      title: "Cold Email Warm-up SOP",
      category: "SOP",
      tags: ["warmup", "deliverability"],
      is_pinned: true,
      content: "# Warm-up Rules\n- **Days 1-7:** Max 5 emails/day\n- **Days 8-14:** Max 10 emails/day\n- **Day 15+:** Up to 25 emails/day\n\n> Immediately move any account with >2 bounces to `Quarantine`.",
    },
    {
      user_id: user.id,
      title: "Daily Manual Outreach Checklist",
      category: "Instructions",
      tags: ["daily", "checklist"],
      is_pinned: false,
      content: "## Morning Routine\n- Check Overview Dashboard for **Follow-ups Due**\n- Verify all Batch 1 accounts are under daily cap\n- Run Spam Guard before copying new templates",
    },
  ]);

  return NextResponse.json({ ok: true });
}
