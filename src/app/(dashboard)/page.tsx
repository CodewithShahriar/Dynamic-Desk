import { createClient } from "@/lib/supabase/server";
import { OverviewClient, type OverviewData } from "@/components/dashboard/OverviewClient";
import { addDaysISO, getTodayISO } from "@/lib/utils";
import { getBatchFollowUpState, parseBatchCycle } from "@/lib/batch-cycle";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  const supabase = await createClient();
  const today = getTodayISO();
  const nextWeek = addDaysISO(7, today);
  const sevenDaysAgo = addDaysISO(-6, today);
  const monthStart = `${today.slice(0, 7)}-01`;

  const [accountsRes, leadsRes, eventsRes, postsRes, logsRes, monthRespRes, batchesRes] = await Promise.all([
    supabase
      .from("email_accounts")
      .select("id, name, email_address, warmup_stage, health_status, daily_cap, sent_today, last_sent_date"),
    supabase
      .from("leads")
      .select("id, company_name, email_address, follow_up_date, status")
      .in("status", ["Pending", "Sent"])
      .lte("follow_up_date", today)
      .order("follow_up_date", { ascending: true })
      .limit(5),
    supabase
      .from("calendar_events")
      .select("id, title, event_date, event_type")
      .gte("event_date", today)
      .lte("event_date", nextWeek)
      .order("event_date", { ascending: true }),
    supabase
      .from("social_posts")
      .select("id, title, publish_date, platform, status")
      .gte("publish_date", today)
      .lte("publish_date", nextWeek)
      .order("publish_date", { ascending: true }),
    supabase
      .from("email_health_logs")
      .select("event_type, delta, log_date")
      .gte("log_date", sevenDaysAgo)
      .lte("log_date", today),
    supabase
      .from("email_health_logs")
      .select("email_account_id, log_date")
      .like("note", "__RESPONSE__%")
      .gte("log_date", monthStart)
      .lte("log_date", today)
      .order("log_date", { ascending: false }),
    supabase
      .from("email_batches")
      .select("id, name, color, description, batch_number")
      .order("batch_number", { ascending: true }),
  ]);

  const accounts = accountsRes.data ?? [];
  const activeAccounts = accounts.filter((a) => a.health_status === "Active");
  const sentToday = accounts.reduce(
    (sum, a) => sum + (a.last_sent_date === today ? a.sent_today : 0),
    0
  );
  const totalCapacity = activeAccounts.reduce((sum, a) => sum + (a.daily_cap || 0), 0);
  const warmupCount = accounts.filter(
    (a) => a.warmup_stage === "New" || a.warmup_stage === "Warming"
  ).length;
  const alertCount = accounts.filter(
    (a) => a.health_status === "Bounced" || a.health_status === "Disabled"
  ).length;

  // Build 7-day chart series
  const logs = logsRes.data ?? [];
  const chartMap = new Map<string, { sent: number; bounced: number }>();
  for (let i = -6; i <= 0; i++) {
    const d = addDaysISO(i, today);
    chartMap.set(d, { sent: 0, bounced: 0 });
  }
  for (const log of logs) {
    const entry = chartMap.get(log.log_date);
    if (!entry) continue;
    if (log.event_type === "sent" || log.event_type === "decremented") {
      entry.sent = Math.max(0, entry.sent + (log.delta || 0));
    } else if (log.event_type === "bounced") {
      entry.bounced += 1;
    }
  }
  // Ensure today's live sentToday is reflected if no logs were created
  const todayEntry = chartMap.get(today);
  if (todayEntry && todayEntry.sent < sentToday) {
    todayEntry.sent = sentToday;
  }

  const chartData = Array.from(chartMap.entries()).map(([date, val]) => {
    const d = new Date(`${date}T00:00:00`);
    return {
      date,
      label: d.toLocaleDateString("en-US", { weekday: "short" }),
      sent: val.sent,
      bounced: val.bounced,
    };
  });

  const events = eventsRes.data ?? [];
  const posts = postsRes.data ?? [];
  const upcomingSchedule = [
    ...events.map((e) => ({
      id: e.id,
      title: e.title,
      date: e.event_date,
      kind: "event" as const,
      meta: e.event_type,
    })),
    ...posts.map((p) => ({
      id: p.id,
      title: p.title,
      date: p.publish_date || today,
      kind: "post" as const,
      meta: `${p.platform} · ${p.status}`,
    })),
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5);

  const monthRespLogs = monthRespRes.data ?? [];
  const accMap = new Map(accounts.map((a) => [a.id, a]));
  const respByEmailMap = new Map<
    string,
    { id: string; name: string; email_address: string; count: number; lastDate: string }
  >();
  for (const r of monthRespLogs) {
    const acc = accMap.get(r.email_account_id);
    if (!acc) continue;
    const existing = respByEmailMap.get(acc.id);
    if (existing) {
      existing.count += 1;
      if (r.log_date > existing.lastDate) existing.lastDate = r.log_date;
    } else {
      respByEmailMap.set(acc.id, {
        id: acc.id,
        name: acc.name,
        email_address: acc.email_address,
        count: 1,
        lastDate: r.log_date,
      });
    }
  }
  const monthlyResponsesByEmail = Array.from(respByEmailMap.values()).sort(
    (a, b) => b.count - a.count
  );

  const batchFollowUps: OverviewData["batchFollowUps"] = [];
  for (const b of batchesRes.data ?? []) {
    const cycle = parseBatchCycle(b.description);
    const fu = getBatchFollowUpState(cycle, today);
    if (!fu.active) continue;

    if (cycle?.fu1_status === "pending" && fu.fu1Date) {
      batchFollowUps.push({
        batchId: b.id,
        batchName: b.name,
        batchColor: b.color,
        stage: "1st Follow-up (Opt)",
        dueDate: fu.fu1Date,
        isDueNow: fu.fu1Due,
        isMandatory: false,
      });
    } else if (cycle?.fu2_status === "pending" && fu.fu2Date) {
      batchFollowUps.push({
        batchId: b.id,
        batchName: b.name,
        batchColor: b.color,
        stage: "2nd Follow-up (Mandatory)",
        dueDate: fu.fu2Date,
        isDueNow: fu.fu2Due,
        isMandatory: true,
      });
    }
  }
  batchFollowUps.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const overviewData: OverviewData = {
    sentToday,
    totalCapacity,
    activeAccounts: activeAccounts.length,
    totalAccounts: accounts.length,
    warmupCount,
    alertCount,
    followUpsDueCount: (leadsRes.data ?? []).length,
    upcomingEventsCount: events.length,
    upcomingPostsCount: posts.length,
    monthlyResponseCount: monthRespLogs.length,
    monthlyResponsesByEmail,
    batchFollowUps,
    chartData,
    dueFollowUps: leadsRes.data ?? [],
    upcomingSchedule,
  };

  return <OverviewClient data={overviewData} />;
}
