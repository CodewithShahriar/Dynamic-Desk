"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Mail,
  Flame,
  AlertTriangle,
  Clock,
  CalendarDays,
  Plus,
  Users,
  FileText,
  StickyNote,
  ArrowUpRight,
  CheckCircle2,
  Sparkles,
  CalendarCheck,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { formatShortDate } from "@/lib/utils";

export interface DailyChartPoint {
  date: string;
  label: string;
  sent: number;
  bounced: number;
}

export interface OverviewData {
  sentToday: number;
  totalCapacity: number;
  activeAccounts: number;
  totalAccounts: number;
  warmupCount: number;
  alertCount: number;
  followUpsDueCount: number;
  upcomingEventsCount: number;
  upcomingPostsCount: number;
  monthlyResponseCount: number;
  monthlyResponsesByEmail: Array<{
    id: string;
    name: string;
    email_address: string;
    count: number;
    lastDate: string;
  }>;
  batchFollowUps: Array<{
    batchId: string;
    batchName: string;
    batchColor: string;
    stage: string;
    dueDate: string;
    isDueNow: boolean;
    isMandatory: boolean;
  }>;
  chartData: DailyChartPoint[];
  dailyWorkData: Array<{
    date: string;
    label: string;
    sent: number;
    collected: number;
    templates: number;
  }>;
  leadStats: {
    total: number;
    pending: number;
    sent: number;
    replied: number;
    collectedToday: number;
  };
  templatesUsedToday: number;
  warmupsToday: number;
  monthlyResponseTrend: Array<{
    date: string;
    label: string;
    responses: number;
  }>;
  dueFollowUps: Array<{
    id: string;
    company_name: string;
    email_address: string;
    follow_up_date: string | null;
    status: string;
  }>;
  upcomingSchedule: Array<{
    id: string;
    title: string;
    date: string;
    kind: "event" | "post";
    meta: string;
  }>;
}

export function OverviewClient({ data }: { data: OverviewData }) {
  const router = useRouter();
  const { toast } = useToast();
  const [seeding, setSeeding] = React.useState(false);

  const handleLoadDemo = async () => {
    setSeeding(true);
    try {
      const res = await fetch("/api/seed", { method: "POST" });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to load demo data");
      }
      toast({
        title: "Demo data loaded",
        description: "Sample batches, emails, leads, templates, posts, and notes added.",
        type: "success",
      });
      router.refresh();
    } catch (err) {
      toast({
        title: "Could not load demo data",
        description: err instanceof Error ? err.message : "Error",
        type: "error",
      });
    } finally {
      setSeeding(false);
    }
  };

  const capacityPct =
    data.totalCapacity > 0
      ? Math.min(100, Math.round((data.sentToday / data.totalCapacity) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            Command Center
          </h1>
          <p className="text-sm text-zinc-400">
            Daily cold email capacity, account health, follow-ups, and social schedule.
          </p>
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/emails?action=new">
            <Button size="sm" variant="primary">
              <Plus className="h-3.5 w-3.5" />
              Add Email
            </Button>
          </Link>
          <Link href="/leads?action=new">
            <Button size="sm" variant="secondary">
              <Users className="h-3.5 w-3.5" />
              Log Lead
            </Button>
          </Link>
          <Link href="/templates?action=new">
            <Button size="sm" variant="secondary">
              <FileText className="h-3.5 w-3.5" />
              New Template
            </Button>
          </Link>
          <Link href="/notes?action=new">
            <Button size="sm" variant="secondary">
              <StickyNote className="h-3.5 w-3.5" />
              New Note
            </Button>
          </Link>
        </div>
      </div>

      {/* Onboarding Banner if empty */}
      {data.totalAccounts === 0 && (
        <Card className="border-yellow-400/30 bg-yellow-950/15">
          <CardContent className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-yellow-400/20 p-2.5 text-yellow-400 shrink-0">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">
                  Welcome to Dynamic Desk
                </h2>
                <p className="mt-1 text-xs text-zinc-400 max-w-xl">
                  Start by creating your first Email Batch (groups of 10) and importing or adding your
                  outreach accounts in the Email Vault.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button size="sm" variant="secondary" onClick={handleLoadDemo} disabled={seeding}>
                {seeding ? "Loading..." : "Load Demo Data"}
              </Button>
              <Link href="/emails?action=new">
                <Button size="sm">Get Started</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-4">
        <Link href="/emails" className="block">
          <Card className="h-full hover:border-yellow-400/40 transition-colors">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-400">Total Emails</span>
                <Mail className="h-4 w-4 text-yellow-400" />
              </div>
              <div className="mt-2 text-2xl font-bold text-zinc-100">{data.totalAccounts}</div>
              <p className="mt-2 text-[11px] text-zinc-500">
                {data.activeAccounts} active in vault
              </p>
            </CardContent>
          </Card>
        </Link>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">Emails Sent Today</span>
              <Mail className="h-4 w-4 text-yellow-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-zinc-100">{data.sentToday}</span>
              <span className="text-xs text-zinc-500">/ {data.totalCapacity} cap</span>
            </div>
            <div className="mt-3 h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-yellow-400 transition-all duration-300"
                style={{ width: `${capacityPct}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-zinc-500">
              {capacityPct}% of active daily quota
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">In Warm-up</span>
              <Flame className="h-4 w-4 text-amber-400" />
            </div>
            <div className="mt-2 text-2xl font-bold text-zinc-100">{data.warmupCount}</div>
            <p className="mt-2 text-[11px] text-zinc-500">
              {data.activeAccounts} active of {data.totalAccounts} total accounts
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">Bounced / Disabled</span>
              <AlertTriangle
                className={`h-4 w-4 ${data.alertCount > 0 ? "text-rose-400" : "text-zinc-500"}`}
              />
            </div>
            <div className="mt-2 text-2xl font-bold text-zinc-100">{data.alertCount}</div>
            <p className="mt-2 text-[11px] text-zinc-500">
              {data.alertCount > 0 ? "Needs quarantine review" : "All accounts healthy"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">Follow-ups Due</span>
              <Clock className="h-4 w-4 text-sky-400" />
            </div>
            <div className="mt-2 text-2xl font-bold text-zinc-100">{data.followUpsDueCount}</div>
            <p className="mt-2 text-[11px] text-zinc-500">Leads ready for follow-up today</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">This Week (Social)</span>
              <CalendarDays className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="mt-2 text-2xl font-bold text-zinc-100">
              {data.upcomingEventsCount + data.upcomingPostsCount}
            </div>
            <p className="mt-2 text-[11px] text-zinc-500">
              {data.upcomingEventsCount} events · {data.upcomingPostsCount} posts
            </p>
          </CardContent>
        </Card>

        <Link href="/emails?filter=responses" className="block">
          <Card className="h-full hover:border-emerald-500/40 transition-colors">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-400">Monthly Responses</span>
                <CalendarCheck className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="mt-2 text-2xl font-bold text-emerald-300">
                {data.monthlyResponseCount}
              </div>
              <p className="mt-2 text-[11px] text-zinc-500">
                From {data.monthlyResponsesByEmail.length} email account
                {data.monthlyResponsesByEmail.length === 1 ? "" : "s"} this month
              </p>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Chart + Analytics Column + Right Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2-Column Analytics Stack */}
        <div className="lg:col-span-2 space-y-6">
          {/* 1. 7-Day Sending Velocity */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>7-Day Sending Velocity</CardTitle>
                <CardDescription>Daily outreach volume vs. bounce events</CardDescription>
              </div>
              <Link href="/emails">
                <Button size="sm" variant="ghost">
                  Email Vault
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.chartData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="sentGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#facc15" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#facc15" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                    <XAxis
                      dataKey="label"
                      stroke="#71717a"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke="#71717a"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      allowDecimals={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#09090b",
                        borderColor: "#27272a",
                        borderRadius: "0.75rem",
                        fontSize: "12px",
                        color: "#f4f4f5",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="sent"
                      name="Emails Sent"
                      stroke="#facc15"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#sentGradient)"
                    />
                    <Area
                      type="monotone"
                      dataKey="bounced"
                      name="Bounced"
                      stroke="#f43f5e"
                      strokeWidth={1.5}
                      fillOpacity={0}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* 2. Email Collect + Monthly Response Charts */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle>Email Collect (7 Days)</CardTitle>
                  <CardDescription>
                    {data.leadStats.total} total · {data.leadStats.pending} pending ·{" "}
                    {data.leadStats.replied} replied
                  </CardDescription>
                </div>
                <Link href="/leads">
                  <Button size="sm" variant="ghost">
                    Leads
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </CardHeader>
              <CardContent>
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.dailyWorkData}
                      margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                      <XAxis
                        dataKey="label"
                        stroke="#71717a"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        stroke="#71717a"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                        allowDecimals={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#09090b",
                          borderColor: "#27272a",
                          borderRadius: "0.75rem",
                          fontSize: "12px",
                          color: "#f4f4f5",
                        }}
                      />
                      <Bar
                        dataKey="collected"
                        name="Emails Collected"
                        fill="#10b981"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle>Monthly Response Trend</CardTitle>
                  <CardDescription>
                    {data.monthlyResponseCount} responses/appts logged this month
                  </CardDescription>
                </div>
                <Link href="/emails?filter=responses">
                  <Button size="sm" variant="ghost">
                    View
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </CardHeader>
              <CardContent>
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.monthlyResponseTrend}
                      margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                      <XAxis
                        dataKey="label"
                        stroke="#71717a"
                        fontSize={10}
                        tickLine={false}
                        axisLine={false}
                        interval={2}
                      />
                      <YAxis
                        stroke="#71717a"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                        allowDecimals={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#09090b",
                          borderColor: "#27272a",
                          borderRadius: "0.75rem",
                          fontSize: "12px",
                          color: "#f4f4f5",
                        }}
                      />
                      <Bar
                        dataKey="responses"
                        name="Responses / Appts"
                        fill="#38bdf8"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* 3. Daily Work Activity Summary */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle>Daily Work &amp; Productivity (7 Days)</CardTitle>
                <CardDescription>
                  Combined daily output: Emails Sent, Leads Collected &amp; Templates Used
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="purple">{data.sentToday} sent today</Badge>
                <Badge variant="success">{data.leadStats.collectedToday} collected</Badge>
                <Badge variant="info">{data.templatesUsedToday} tpl used</Badge>
                {data.warmupsToday > 0 && (
                  <Badge variant="warning">{data.warmupsToday} warm-ups</Badge>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.dailyWorkData}
                    margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                    <XAxis
                      dataKey="label"
                      stroke="#71717a"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke="#71717a"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      allowDecimals={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#09090b",
                        borderColor: "#27272a",
                        borderRadius: "0.75rem",
                        fontSize: "12px",
                        color: "#f4f4f5",
                      }}
                    />
                    <Bar dataKey="sent" name="Emails Sent" fill="#facc15" radius={[4, 4, 0, 0]} />
                    <Bar
                      dataKey="collected"
                      name="Leads Collected"
                      fill="#10b981"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="templates"
                      name="Templates Used"
                      fill="#a855f7"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Follow-ups & Monthly Responses */}
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle>Batch Follow-up Schedule</CardTitle>
                <CardDescription>
                  3-day &amp; 7-day follow-up dates across all batches
                </CardDescription>
              </div>
              <Link href="/emails?filter=followup">
                <Button size="sm" variant="ghost">
                  Due Today
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {data.batchFollowUps.length === 0 ? (
                <p className="py-4 text-xs text-zinc-500">
                  No active batch follow-up cycles scheduled.
                </p>
              ) : (
                data.batchFollowUps.map((bf) => (
                  <Link
                    key={`${bf.batchId}-${bf.stage}`}
                    href={`/emails?batch=${bf.batchId}`}
                    className="flex items-center justify-between rounded-lg border border-zinc-800/70 bg-zinc-950/60 px-3 py-2.5 hover:border-zinc-700 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: bf.batchColor }}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-100 truncate">
                          {bf.batchName}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate">{bf.stage}</p>
                      </div>
                    </div>
                    <Badge
                      variant={
                        bf.isDueNow
                          ? bf.isMandatory
                            ? "danger"
                            : "warning"
                          : "outline"
                      }
                    >
                      {bf.isDueNow ? "DUE TODAY" : formatShortDate(bf.dueDate)}
                    </Badge>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle>Monthly Responses &amp; Appts</CardTitle>
                <CardDescription>
                  {data.monthlyResponseCount} total this month by sender email
                </CardDescription>
              </div>
              <Link href="/emails?filter=responses">
                <Button size="sm" variant="ghost">
                  View Emails
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {data.monthlyResponsesByEmail.length === 0 ? (
                <p className="py-4 text-xs text-zinc-500">
                  No responses logged this month yet. Mark +1 Appt in Email Vault.
                </p>
              ) : (
                data.monthlyResponsesByEmail.map((item) => (
                  <Link
                    key={item.id}
                    href={`/emails?q=${encodeURIComponent(item.email_address)}`}
                    className="flex items-center justify-between rounded-lg border border-emerald-500/20 bg-emerald-950/15 px-3 py-2.5 hover:border-emerald-500/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-mono font-medium text-emerald-200 truncate">
                        {item.email_address}
                      </p>
                      <p className="text-[11px] text-zinc-400 truncate">
                        {item.name} · Last: {formatShortDate(item.lastDate)}
                      </p>
                    </div>
                    <Badge variant="success">{item.count} Appt</Badge>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle>Follow-ups Due</CardTitle>
                <CardDescription>Auto-scheduled outreach reminders</CardDescription>
              </div>
              <Link href="/leads">
                <Button size="sm" variant="ghost">
                  All Leads
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {data.dueFollowUps.length === 0 ? (
                <div className="flex items-center gap-2 py-4 text-xs text-zinc-500">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500/70" />
                  No follow-ups overdue today.
                </div>
              ) : (
                data.dueFollowUps.map((lead) => (
                  <Link
                    key={lead.id}
                    href={`/leads?q=${encodeURIComponent(lead.email_address)}`}
                    className="flex items-center justify-between rounded-lg border border-zinc-800/70 bg-zinc-950/60 px-3 py-2.5 hover:border-zinc-700 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-zinc-200 truncate">
                        {lead.company_name}
                      </p>
                      <p className="text-[11px] text-zinc-500 truncate">{lead.email_address}</p>
                    </div>
                    <Badge variant="warning">{formatShortDate(lead.follow_up_date)}</Badge>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle>This Week&apos;s Social</CardTitle>
                <CardDescription>Holidays, Dibosh &amp; scheduled posts</CardDescription>
              </div>
              <Link href="/social">
                <Button size="sm" variant="ghost">
                  Planner
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {data.upcomingSchedule.length === 0 ? (
                <p className="py-4 text-xs text-zinc-500">
                  No holidays or posts scheduled for the next 7 days.
                </p>
              ) : (
                data.upcomingSchedule.map((item) => (
                  <Link
                    key={`${item.kind}-${item.id}`}
                    href="/social"
                    className="flex items-center justify-between rounded-lg border border-zinc-800/70 bg-zinc-950/60 px-3 py-2.5 hover:border-zinc-700 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-zinc-200 truncate">{item.title}</p>
                      <p className="text-[11px] text-zinc-500 truncate">{item.meta}</p>
                    </div>
                    <Badge variant={item.kind === "event" ? "warning" : "purple"}>
                      {formatShortDate(item.date)}
                    </Badge>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
