import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { encryptSecret } from "@/lib/crypto";
import { getTodayISO } from "@/lib/utils";
import type { EmailAccount } from "@/types/database";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const today = getTodayISO();

  const { data: existing, error: fetchErr } = await supabase
    .from("email_accounts")
    .select("*")
    .eq("id", id)
    .single();

  if (fetchErr || !existing) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  const current = existing as EmailAccount;
  const currentSentToday = current.last_sent_date === today ? current.sent_today : 0;

  const updates: Record<string, unknown> = {};

  if (body.action === "increment") {
    if (current.health_status === "Disabled") {
      return NextResponse.json(
        { error: "Account is Disabled and locked from sending." },
        { status: 400 }
      );
    }
    updates.sent_today = currentSentToday + 1;
    updates.last_sent_date = today;
  } else if (body.action === "decrement") {
    updates.sent_today = Math.max(0, currentSentToday - 1);
    updates.last_sent_date = today;
  } else if (body.action === "quarantine_bounce") {
    updates.health_status = "Bounced";
    updates.warmup_stage = "Quarantine";
    updates.bounce_count = current.bounce_count + 1;
  } else if (body.action === "disable") {
    updates.health_status = "Disabled";
    updates.batch_id = null;
  } else if (body.action === "reactivate") {
    updates.health_status = "Active";
    if (current.warmup_stage === "Quarantine") {
      updates.warmup_stage = "Warming";
    }
    if (!current.batch_id) {
      const [batchesRes, accRes] = await Promise.all([
        supabase.from("email_batches").select("id, batch_number").order("batch_number", { ascending: true }),
        supabase.from("email_accounts").select("batch_id").neq("health_status", "Disabled"),
      ]);
      const counts = new Map<string, number>();
      for (const a of accRes.data ?? []) {
        if (a.batch_id) counts.set(a.batch_id, (counts.get(a.batch_id) || 0) + 1);
      }
      const openBatch = (batchesRes.data ?? []).find((b) => (counts.get(b.id) || 0) < 10);
      if (openBatch) {
        updates.batch_id = openBatch.id;
      }
    }
  } else if (body.action === "warmup_tick") {
    updates.warmup_stage = current.warmup_stage === "New" ? "Warming" : current.warmup_stage;
    if (current.warmup_stage === "New" && current.daily_cap < 5) {
      updates.daily_cap = 5;
    }
  } else if (body.action === "promote_ready") {
    updates.warmup_stage = "Ready";
    updates.daily_cap = 10;
  } else if (body.action === "log_response") {
    await supabase.from("email_health_logs").insert({
      user_id: user.id,
      email_account_id: id,
      event_type: "warmup_updated",
      delta: 0,
      log_date: today,
      note: `__RESPONSE__:${body.kind || "Appointment / Response"}`,
    });
    return NextResponse.json({ ok: true, email_account_id: id, log_date: today });
  } else {
    if (body.name !== undefined) updates.name = String(body.name).trim();
    if (body.email_address !== undefined)
      updates.email_address = String(body.email_address).trim().toLowerCase();
    if (body.batch_id !== undefined) updates.batch_id = body.batch_id || null;
    if (body.master_forwarded !== undefined)
      updates.master_forwarded = Boolean(body.master_forwarded);
    if (body.warmup_stage !== undefined) {
      const isSuper = body.warmup_stage === "Super";
      updates.warmup_stage = isSuper ? "Ready" : body.warmup_stage;
      if (body.daily_cap === undefined) {
        const capMap: Record<string, number> = {
          New: 2,
          Warming: 5,
          Ready: 10,
          Super: 15,
          Quarantine: 2,
        };
        if (capMap[body.warmup_stage] !== undefined) {
          updates.daily_cap = capMap[body.warmup_stage];
        }
      }
    }
    if (body.health_status !== undefined) updates.health_status = body.health_status;
    if (body.account_created_date !== undefined)
      updates.account_created_date = body.account_created_date;
    if (body.daily_cap !== undefined) updates.daily_cap = Number(body.daily_cap);
    if (body.sent_today !== undefined) {
      updates.sent_today = Number(body.sent_today);
      updates.last_sent_date = today;
    }
    if (body.bounce_count !== undefined) updates.bounce_count = Number(body.bounce_count);
    if (body.notes !== undefined) updates.notes = body.notes || null;
    if (body.password && String(body.password).trim() !== "") {
      updates.password_encrypted = encryptSecret(String(body.password));
    }
    if (body.app_password && String(body.app_password).trim() !== "") {
      updates.app_password_encrypted = encryptSecret(String(body.app_password));
    }
  }

  const { data: updated, error: updateErr } = await supabase
    .from("email_accounts")
    .update(updates)
    .eq("id", id)
    .select("*")
    .single();

  if (updateErr) {
    return NextResponse.json({ error: updateErr.message }, { status: 400 });
  }

  // Record health log for counter & status actions
  if (body.action) {
    const eventMap: Record<string, { event_type: string; delta: number; note: string }> = {
      increment: { event_type: "sent", delta: 1, note: "Logged +1 email sent" },
      decrement: { event_type: "decremented", delta: -1, note: "Adjusted -1 email sent" },
      quarantine_bounce: {
        event_type: "bounced",
        delta: 1,
        note: "Marked Bounced & moved to Quarantine",
      },
      disable: { event_type: "disabled", delta: 0, note: "Account disabled & locked" },
      reactivate: { event_type: "reactivated", delta: 0, note: "Account reactivated" },
      warmup_tick: { event_type: "warmup_updated", delta: 1, note: "Warm-up session logged (+1)" },
      promote_ready: { event_type: "warmup_updated", delta: 0, note: "Promoted to Ready (25/day)" },
    };
    const logMeta = eventMap[body.action];
    if (logMeta) {
      await supabase.from("email_health_logs").insert({
        user_id: user.id,
        email_account_id: id,
        event_type: logMeta.event_type,
        delta: logMeta.delta,
        log_date: today,
        note: logMeta.note,
      });
    }
  }

  const row = updated as EmailAccount;
  return NextResponse.json({
    id: row.id,
    user_id: row.user_id,
    batch_id: row.batch_id,
    name: row.name,
    email_address: row.email_address,
    master_forwarded: row.master_forwarded,
    warmup_stage: row.warmup_stage,
    health_status: row.health_status,
    account_created_date: row.account_created_date,
    daily_cap: row.daily_cap,
    sent_today: row.last_sent_date === today ? row.sent_today : 0,
    last_sent_date: row.last_sent_date,
    bounce_count: row.bounce_count,
    notes: row.notes,
    created_at: row.created_at,
    updated_at: row.updated_at,
    has_password: Boolean(row.password_encrypted),
    has_app_password: Boolean(row.app_password_encrypted),
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { error } = await supabase.from("email_accounts").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
