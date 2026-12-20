import { createClient } from "@/lib/supabase/server";
import { EmailVaultClient } from "@/components/emails/EmailVaultClient";
import { addDaysISO, getTodayISO } from "@/lib/utils";
import type { EmailAccount, EmailAccountView, EmailBatch } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function EmailsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; action?: string; filter?: string; batch?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const today = getTodayISO();
  const yesterday = addDaysISO(-1, today);

  const [accountsRes, batchesRes, logsRes, warmupLogsRes, responseLogsRes] = await Promise.all([
    supabase.from("email_accounts").select("*").order("created_at", { ascending: true }),
    supabase.from("email_batches").select("*").order("batch_number", { ascending: true }),
    supabase
      .from("email_health_logs")
      .select("email_account_id, event_type, delta, log_date")
      .gte("log_date", yesterday)
      .lte("log_date", today),
    supabase
      .from("email_health_logs")
      .select("email_account_id, delta")
      .eq("event_type", "warmup_updated"),
    supabase
      .from("email_health_logs")
      .select("email_account_id, log_date")
      .like("note", "__RESPONSE__%"),
  ]);

  const warmupCountByAccount: Record<string, number> = {};
  for (const w of warmupLogsRes.data ?? []) {
    if (w.delta > 0) {
      warmupCountByAccount[w.email_account_id] =
        (warmupCountByAccount[w.email_account_id] || 0) + w.delta;
    }
  }

  const responseCountByAccount: Record<string, number> = {};
  for (const r of responseLogsRes.data ?? []) {
    responseCountByAccount[r.email_account_id] =
      (responseCountByAccount[r.email_account_id] || 0) + 1;
  }

  const rawAccounts = (accountsRes.data ?? []) as EmailAccount[];
  const accountBatchMap = new Map<string, string>();
  for (const row of rawAccounts) {
    if (row.batch_id) accountBatchMap.set(row.id, row.batch_id);
  }

  // Compute yesterday's sends per batch from health logs + fallback to last_sent_date
  const batchYesterdayLogs = new Map<string, number>();
  for (const log of logsRes.data ?? []) {
    if (
      log.log_date === yesterday &&
      (log.event_type === "sent" || log.event_type === "decremented")
    ) {
      const bId = accountBatchMap.get(log.email_account_id);
      if (bId) {
        batchYesterdayLogs.set(bId, Math.max(0, (batchYesterdayLogs.get(bId) || 0) + (log.delta || 0)));
      }
    }
  }

  const batchYesterdayFallback = new Map<string, number>();
  for (const row of rawAccounts) {
    if (row.batch_id && row.last_sent_date === yesterday && row.sent_today > 0) {
      batchYesterdayFallback.set(
        row.batch_id,
        (batchYesterdayFallback.get(row.batch_id) || 0) + row.sent_today
      );
    }
  }

  const yesterdayByBatch: Record<string, number> = {};
  for (const b of (batchesRes.data ?? []) as EmailBatch[]) {
    yesterdayByBatch[b.id] = Math.max(
      batchYesterdayLogs.get(b.id) || 0,
      batchYesterdayFallback.get(b.id) || 0
    );
  }

  const initialAccounts: EmailAccountView[] = rawAccounts.map((row) => ({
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
  }));

  return (
    <EmailVaultClient
      initialAccounts={initialAccounts}
      initialBatches={(batchesRes.data ?? []) as EmailBatch[]}
      yesterdayByBatch={yesterdayByBatch}
      initialWarmupCounts={warmupCountByAccount}
      initialResponseCounts={responseCountByAccount}
      initialResponsesOnly={params.filter === "responses"}
      initialFollowUpsOnly={params.filter === "followup"}
      initialBatchId={params.batch || "all"}
      initialSearch={params.q || ""}
      openNewOnMount={params.action === "new"}
    />
  );
}
