import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { encryptSecret } from "@/lib/crypto";
import { getTodayISO } from "@/lib/utils";
import type { EmailAccount, EmailBatch } from "@/types/database";

const AUTO_BATCH_COLORS = [
  "#6366f1",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#06b6d4",
  "#8b5cf6",
  "#f97316",
  "#3b82f6",
];

function toView(row: EmailAccount, today: string) {
  const sentToday = row.last_sent_date === today ? row.sent_today : 0;
  return {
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
    sent_today: sentToday,
    last_sent_date: row.last_sent_date,
    bounce_count: row.bounce_count,
    notes: row.notes,
    created_at: row.created_at,
    updated_at: row.updated_at,
    has_password: Boolean(row.password_encrypted),
    has_app_password: Boolean(row.app_password_encrypted),
  };
}

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const today = getTodayISO();
  const { data, error } = await supabase
    .from("email_accounts")
    .select("*")
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json((data || []).map((row) => toView(row as EmailAccount, today)));
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const today = getTodayISO();

  // Support both single insert and bulk CSV array
  const items = Array.isArray(body) ? body : [body];

  // Fetch existing batches and accounts for auto-assignment & duplicate skipping
  const [batchesRes, existingAccRes] = await Promise.all([
    supabase.from("email_batches").select("*").order("batch_number", { ascending: true }),
    supabase.from("email_accounts").select("id, batch_id, email_address"),
  ]);

  const batches: EmailBatch[] = (batchesRes.data ?? []) as EmailBatch[];
  const batchCounts = new Map<string, number>();
  const existingEmailSet = new Set<string>();
  for (const b of batches) batchCounts.set(b.id, 0);
  for (const acc of existingAccRes.data ?? []) {
    if (acc.batch_id) {
      batchCounts.set(acc.batch_id, (batchCounts.get(acc.batch_id) || 0) + 1);
    }
    if (acc.email_address) {
      existingEmailSet.add(acc.email_address.trim().toLowerCase());
    }
  }

  const getNextAutoBatchId = async (): Promise<string | null> => {
    for (const b of batches) {
      if ((batchCounts.get(b.id) || 0) < 10) {
        batchCounts.set(b.id, (batchCounts.get(b.id) || 0) + 1);
        return b.id;
      }
    }
    const nextNum =
      batches.length > 0 ? Math.max(...batches.map((b) => b.batch_number)) + 1 : 1;
    const color = AUTO_BATCH_COLORS[(nextNum - 1) % AUTO_BATCH_COLORS.length];
    const { data: newBatch } = await supabase
      .from("email_batches")
      .insert({
        user_id: user.id,
        name: `Batch ${nextNum}`,
        batch_number: nextNum,
        color,
        description: `Auto-grouped batch ${nextNum} (up to 10 accounts)`,
      })
      .select("*")
      .single();

    if (newBatch) {
      const created = newBatch as EmailBatch;
      batches.push(created);
      batchCounts.set(created.id, 1);
      return created.id;
    }
    return null;
  };

  const isBulk = Array.isArray(body);
  let skippedCount = 0;
  const records = [];

  for (const item of items) {
    const normalizedEmail = String(item.email_address || "").trim().toLowerCase();
    if (!normalizedEmail || existingEmailSet.has(normalizedEmail)) {
      if (!isBulk) {
        return NextResponse.json(
          { error: "This email address already exists in your vault." },
          { status: 400 }
        );
      }
      skippedCount++;
      continue;
    }
    existingEmailSet.add(normalizedEmail);

    const rawStage = item.warmup_stage || "New";
    const isSuper = rawStage === "Super";
    const warmupStage = isSuper ? "Ready" : rawStage;
    const defaultCap = isSuper
      ? 15
      : warmupStage === "Ready"
      ? 10
      : warmupStage === "Warming"
      ? 5
      : 2;
    let resolvedBatchId: string | null =
      item.batch_id && item.batch_id !== "auto" ? item.batch_id : null;
    if (!resolvedBatchId) {
      resolvedBatchId = await getNextAutoBatchId();
    }

    records.push({
      user_id: user.id,
      batch_id: resolvedBatchId,
      name: String(item.name || "").trim(),
      email_address: normalizedEmail,
      password_encrypted: item.password ? encryptSecret(String(item.password)) : "",
      app_password_encrypted: item.app_password ? encryptSecret(String(item.app_password)) : "",
      master_forwarded: Boolean(item.master_forwarded),
      warmup_stage: warmupStage,
      health_status: item.health_status || "Active",
      account_created_date: item.account_created_date || today,
      daily_cap:
        item.daily_cap !== undefined && item.daily_cap !== ""
          ? Number(item.daily_cap)
          : defaultCap,
      sent_today: Number(item.sent_today || 0),
      last_sent_date: today,
      bounce_count: Number(item.bounce_count || 0),
      notes: item.notes || null,
    });
  }

  if (records.length === 0) {
    return NextResponse.json({ inserted: [], skippedCount }, { status: 201 });
  }

  const { data, error } = await supabase
    .from("email_accounts")
    .insert(records)
    .select("*");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const views = (data || []).map((row) => toView(row as EmailAccount, today));
  return NextResponse.json(
    isBulk ? { inserted: views, skippedCount } : views[0],
    { status: 201 }
  );
}
