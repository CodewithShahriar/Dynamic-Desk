import { createClient } from "@/lib/supabase/server";
import { LeadsClient } from "@/components/leads/LeadsClient";
import type { Lead } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; action?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();

  const [leadsRes, accountsRes] = await Promise.all([
    supabase.from("leads").select("*").order("created_at", { ascending: false }),
    supabase
      .from("email_accounts")
      .select("id, name, email_address")
      .eq("health_status", "Active")
      .order("name", { ascending: true }),
  ]);

  return (
    <LeadsClient
      initialLeads={(leadsRes.data ?? []) as Lead[]}
      accounts={accountsRes.data ?? []}
      initialSearch={params.q || ""}
      openNewOnMount={params.action === "new"}
    />
  );
}
