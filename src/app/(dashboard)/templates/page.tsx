import { createClient } from "@/lib/supabase/server";
import { TemplatesClient } from "@/components/templates/TemplatesClient";
import { addDaysISO, getTodayISO } from "@/lib/utils";
import type { EmailBatch, EmailTemplate, EmailTemplateWithUsage } from "@/types/database";

export const dynamic = "force-dynamic";

export interface TemplateWithStats extends EmailTemplateWithUsage {
  total_used: number;
}

export default async function TemplatesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; action?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const today = getTodayISO();
  const sevenDaysAgo = addDaysISO(-6, today);

  const [templatesRes, logsRes, batchesRes] = await Promise.all([
    supabase.from("email_templates").select("*").order("updated_at", { ascending: false }),
    supabase.from("template_usage_logs").select("template_id, used_date"),
    supabase.from("email_batches").select("*").order("batch_number", { ascending: true }),
  ]);

  const usageMap = new Map<string, { today: number; week: number; total: number }>();
  for (const log of logsRes.data ?? []) {
    const cur = usageMap.get(log.template_id) || { today: 0, week: 0, total: 0 };
    cur.total += 1;
    if (log.used_date >= sevenDaysAgo) cur.week += 1;
    if (log.used_date === today) cur.today += 1;
    usageMap.set(log.template_id, cur);
  }

  const initialTemplates: TemplateWithStats[] = (templatesRes.data ?? []).map((t) => {
    const tpl = t as EmailTemplate;
    const stats = usageMap.get(tpl.id) || { today: 0, week: 0, total: 0 };
    return {
      ...tpl,
      usage_today: stats.today,
      usage_last_7_days: stats.week,
      total_used: stats.total,
    };
  });

  return (
    <TemplatesClient
      initialTemplates={initialTemplates}
      batches={(batchesRes.data ?? []) as EmailBatch[]}
      initialSearch={params.q || ""}
      openNewOnMount={params.action === "new"}
    />
  );
}
