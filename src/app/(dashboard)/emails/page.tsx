import { createClient } from "@/lib/supabase/server";
import { EmailVaultClient } from "@/components/emails/EmailVaultClient";
import { getTodayISO } from "@/lib/utils";
import type { EmailAccount, EmailAccountView, EmailBatch } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function EmailsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; action?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const today = getTodayISO();

  const [accountsRes, batchesRes] = await Promise.all([
    supabase.from("email_accounts").select("*").order("created_at", { ascending: true }),
    supabase.from("email_batches").select("*").order("batch_number", { ascending: true }),
  ]);

  const initialAccounts: EmailAccountView[] = (accountsRes.data ?? []).map((r) => {
    const row = r as EmailAccount;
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
      sent_today: row.last_sent_date === today ? row.sent_today : 0,
      last_sent_date: row.last_sent_date,
      bounce_count: row.bounce_count,
      notes: row.notes,
      created_at: row.created_at,
      updated_at: row.updated_at,
      has_password: Boolean(row.password_encrypted),
      has_app_password: Boolean(row.app_password_encrypted),
    };
  });

  return (
    <EmailVaultClient
      initialAccounts={initialAccounts}
      initialBatches={(batchesRes.data ?? []) as EmailBatch[]}
      initialSearch={params.q || ""}
      openNewOnMount={params.action === "new"}
    />
  );
}
