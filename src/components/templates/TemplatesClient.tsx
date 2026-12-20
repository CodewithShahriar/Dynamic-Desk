"use client";

import * as React from "react";
import {
  Plus,
  Search,
  Copy,
  Pencil,
  Trash2,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  Clock,
  Lock,
  CheckCircle2,
  Layers,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import {
  analyzeSpamRisk,
  cn,
  daysSince,
  extractTemplateVariables,
  fillTemplateVariables,
  formatShortDate,
  getTodayISO,
} from "@/lib/utils";
import type { EmailBatch } from "@/types/database";
import type { TemplateWithStats } from "@/app/(dashboard)/templates/page";

const COOLDOWN_DAYS = 21; // 3 weeks per batch
const BATCH_USAGE_STORAGE_KEY = "dynamic_desk_template_batch_usage_v1";

type BatchUsageMap = Record<string, Record<string, string>>; // templateId -> { batchId: YYYY-MM-DD }

export function TemplatesClient({
  initialTemplates,
  batches,
  initialSearch = "",
  openNewOnMount = false,
}: {
  initialTemplates: TemplateWithStats[];
  batches: EmailBatch[];
  initialSearch?: string;
  openNewOnMount?: boolean;
}) {
  const { toast } = useToast();
  const [templates, setTemplates] = React.useState<TemplateWithStats[]>(initialTemplates);
  const [search, setSearch] = React.useState(initialSearch);
  const [categoryFilter, setCategoryFilter] = React.useState<
    "all" | "Normal Email" | "Follow-up"
  >("all");
  const [availableOnly, setAvailableOnly] = React.useState(false);

  // Active batch selector for 21-day per-batch cooldown
  const [selectedBatchId, setSelectedBatchId] = React.useState<string>(
    batches[0]?.id || ""
  );
  const [batchUsage, setBatchUsage] = React.useState<BatchUsageMap>({});

  // Add/Edit Modal (No Title field — only Category, Subject, Body)
  const [editorOpen, setEditorOpen] = React.useState(openNewOnMount);
  const [editing, setEditing] = React.useState<TemplateWithStats | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [category, setCategory] = React.useState<"Normal Email" | "Follow-up">(
    "Normal Email"
  );
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");

  // Variable Fill & Copy Modal
  const [fillTarget, setFillTarget] = React.useState<{
    tpl: TemplateWithStats;
    mode: "subject" | "body";
  } | null>(null);
  const [varValues, setVarValues] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(BATCH_USAGE_STORAGE_KEY);
      if (raw) {
        setBatchUsage(JSON.parse(raw) as BatchUsageMap);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const persistBatchUsage = (next: BatchUsageMap) => {
    setBatchUsage(next);
    try {
      localStorage.setItem(BATCH_USAGE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const batchMap = React.useMemo(
    () => new Map(batches.map((b) => [b.id, b])),
    [batches]
  );

  const selectedBatch = selectedBatchId ? batchMap.get(selectedBatchId) : undefined;

  const getBatchCooldown = React.useCallback(
    (templateId: string, batchId: string) => {
      if (!batchId) return { locked: false, daysLeft: 0, usedDate: null as string | null };
      const usedDate = batchUsage[templateId]?.[batchId] || null;
      if (!usedDate) return { locked: false, daysLeft: 0, usedDate: null };
      const elapsed = daysSince(usedDate);
      const daysLeft = Math.max(0, COOLDOWN_DAYS - elapsed);
      return {
        locked: daysLeft > 0,
        daysLeft,
        usedDate,
      };
    },
    [batchUsage]
  );

  const liveSpam = React.useMemo(() => analyzeSpamRisk(subject, body), [subject, body]);

  const openAddModal = () => {
    setEditing(null);
    setCategory(categoryFilter === "Follow-up" ? "Follow-up" : "Normal Email");
    setSubject("");
    setBody("");
    setEditorOpen(true);
  };

  const openEditModal = (tpl: TemplateWithStats) => {
    setEditing(tpl);
    setCategory(tpl.category === "Follow-up" ? "Follow-up" : "Normal Email");
    setSubject(tpl.subject);
    setBody(tpl.body);
    setEditorOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const supabase = createClient();
      const autoTitle = subject.trim().slice(0, 60) || "Email Template";
      const payload = {
        title: autoTitle,
        category,
        subject: subject.trim(),
        body: body.trim(),
      };

      if (editing) {
        const { data, error } = await supabase
          .from("email_templates")
          .update(payload)
          .eq("id", editing.id)
          .select("*")
          .single();
        if (error) throw error;
        setTemplates((prev) =>
          prev.map((t) =>
            t.id === editing.id
              ? {
                  ...t,
                  ...data,
                }
              : t
          )
        );
        toast({ title: "Template updated", type: "success" });
      } else {
        const { data, error } = await supabase
          .from("email_templates")
          .insert(payload)
          .select("*")
          .single();
        if (error) throw error;
        setTemplates((prev) => [
          {
            ...data,
            usage_today: 0,
            usage_last_7_days: 0,
            total_used: 0,
          } as TemplateWithStats,
          ...prev,
        ]);
        toast({ title: "Template created", type: "success" });
      }
      setEditorOpen(false);
    } catch (err) {
      toast({
        title: "Failed to save template",
        description: err instanceof Error ? err.message : "Database error",
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const recordUsageAndCopy = async (
    tpl: TemplateWithStats,
    textToCopy: string,
    label: string
  ) => {
    await navigator.clipboard.writeText(textToCopy);
    const supabase = createClient();
    const today = getTodayISO();
    const now = new Date().toISOString();

    await Promise.all([
      supabase.from("template_usage_logs").insert({
        template_id: tpl.id,
        used_date: today,
      }),
      supabase.from("email_templates").update({ last_used_at: now }).eq("id", tpl.id),
    ]);

    setTemplates((prev) =>
      prev.map((t) =>
        t.id === tpl.id
          ? {
              ...t,
              last_used_at: now,
              usage_today: t.usage_today + 1,
              usage_last_7_days: t.usage_last_7_days + 1,
              total_used: t.total_used + 1,
            }
          : t
      )
    );

    if (selectedBatchId) {
      const nextMap: BatchUsageMap = {
        ...batchUsage,
        [tpl.id]: {
          ...(batchUsage[tpl.id] || {}),
          [selectedBatchId]: today,
        },
      };
      persistBatchUsage(nextMap);
    }

    toast({
      title: `${label} copied`,
      description: selectedBatch
        ? `Logged for ${selectedBatch.name} (21d cooldown started)`
        : undefined,
      type: "success",
    });
  };

  const handleCopyClick = async (tpl: TemplateWithStats, mode: "subject" | "body") => {
    if (selectedBatchId) {
      const cd = getBatchCooldown(tpl.id, selectedBatchId);
      if (cd.locked) {
        toast({
          title: `Locked for ${selectedBatch?.name}`,
          description: `Used on ${formatShortDate(cd.usedDate)}. Wait ${cd.daysLeft}d or switch batch.`,
          type: "warning",
        });
        return;
      }
    }

    const targetText = mode === "subject" ? tpl.subject : tpl.body;
    const vars = extractTemplateVariables(targetText);
    if (vars.length > 0) {
      const initial: Record<string, string> = {};
      vars.forEach((v) => {
        initial[v] = "";
      });
      setVarValues(initial);
      setFillTarget({ tpl, mode });
      return;
    }

    await recordUsageAndCopy(tpl, targetText, mode === "subject" ? "Subject" : "Body");
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this template?")) return;
    const supabase = createClient();
    const { error } = await supabase.from("email_templates").delete().eq("id", id);
    if (!error) {
      setTemplates((prev) => prev.filter((t) => t.id !== id));
      toast({ title: "Template deleted", type: "info" });
    }
  };

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((t) => {
      if (categoryFilter !== "all" && t.category !== categoryFilter) return false;
      if (availableOnly && selectedBatchId) {
        const cd = getBatchCooldown(t.id, selectedBatchId);
        if (cd.locked) return false;
      }
      if (q) {
        return (
          t.subject.toLowerCase().includes(q) ||
          t.body.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [templates, search, categoryFilter, availableOnly, selectedBatchId, getBatchCooldown]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            Email Template Vault
          </h1>
          <p className="text-sm text-zinc-400">
            21-day per-batch cooldown tracking · Select active batch before copying
          </p>
        </div>

        <Button size="sm" onClick={openAddModal}>
          <Plus className="h-3.5 w-3.5" />
          New Template
        </Button>
      </div>

      {/* Active Batch Selector Bar */}
      <div className="rounded-xl border border-yellow-400/25 bg-zinc-900/70 p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-yellow-300">
            <Layers className="h-4 w-4" />
            Active Batch:
          </span>
          {batches.length === 0 ? (
            <span className="text-xs text-zinc-400">
              No batches yet — add one in Email Vault to enable per-batch locks.
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              {batches.map((b) => {
                const active = selectedBatchId === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBatchId(b.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
                      active
                        ? "border-yellow-400/60 bg-yellow-400/20 text-yellow-200"
                        : "border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:text-zinc-200"
                    )}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: b.color }}
                    />
                    {b.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {selectedBatch && (
          <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => setAvailableOnly(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-700 bg-zinc-950"
            />
            Available for {selectedBatch.name} only
          </label>
        )}
      </div>

      {/* Category Filter + Search */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="inline-flex rounded-xl border border-zinc-800 bg-zinc-900/70 p-1 shrink-0">
          {(["all", "Normal Email", "Follow-up"] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                categoryFilter === cat
                  ? "bg-yellow-400 text-zinc-950 font-semibold"
                  : "text-zinc-400 hover:text-zinc-200"
              )}
            >
              {cat === "all" ? "All" : cat}
            </button>
          ))}
        </div>

        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
          <Input
            placeholder="Search subject or email body..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      {/* 3-Column Taller Grid */}
      {filtered.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-sm font-medium text-zinc-300">No templates found</p>
          <p className="mt-1 text-xs text-zinc-500">
            Create a Normal Email or Follow-up template with variables like{" "}
            <code className="text-yellow-300">{"{{company_name}}"}</code>.
          </p>
          <Button size="sm" className="mt-4" onClick={openAddModal}>
            <Plus className="h-4 w-4" />
            Create Template
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((tpl) => {
            const spam = analyzeSpamRisk(tpl.subject, tpl.body);
            const vars = extractTemplateVariables(`${tpl.subject}\n${tpl.body}`);
            const cooldown = selectedBatchId
              ? getBatchCooldown(tpl.id, selectedBatchId)
              : { locked: false, daysLeft: 0, usedDate: null };

            const recentBatches = Object.entries(batchUsage[tpl.id] || {})
              .map(([bId, usedDate]) => {
                const b = batchMap.get(bId);
                if (!b) return null;
                const left = Math.max(0, COOLDOWN_DAYS - daysSince(usedDate));
                if (left === 0) return null;
                return { batch: b, daysLeft: left };
              })
              .filter(Boolean) as Array<{ batch: EmailBatch; daysLeft: number }>;

            return (
              <Card
                key={tpl.id}
                className={cn(
                  "flex flex-col justify-between min-h-[420px] transition-colors",
                  cooldown.locked
                    ? "border-rose-500/40 bg-rose-950/10"
                    : "hover:border-zinc-700"
                )}
              >
                <CardHeader className="pb-2 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge variant={tpl.category === "Follow-up" ? "warning" : "purple"}>
                        {tpl.category === "Follow-up" ? "Follow-up" : "Normal Email"}
                      </Badge>
                      <Badge
                        variant={
                          spam.risk === "Low"
                            ? "success"
                            : spam.risk === "Medium"
                            ? "warning"
                            : "danger"
                        }
                      >
                        {spam.risk === "Low" ? (
                          <ShieldCheck className="h-3 w-3" />
                        ) : (
                          <ShieldAlert className="h-3 w-3" />
                        )}
                        {spam.risk}
                      </Badge>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(tpl)}
                        className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(tpl.id)}
                        className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Subject */}
                  <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/70 px-3 py-2">
                    <span className="text-[10px] uppercase tracking-wider text-zinc-500 block">
                      Subject
                    </span>
                    <p className="text-sm font-semibold text-zinc-100 leading-snug mt-0.5">
                      {tpl.subject}
                    </p>
                  </div>
                </CardHeader>

                <CardContent className="flex-1 flex flex-col justify-between gap-3 pt-1">
                  {/* Taller Body Preview */}
                  <div className="flex-1 rounded-lg border border-zinc-800/80 bg-zinc-950/70 p-3 text-xs text-zinc-300 whitespace-pre-wrap leading-relaxed min-h-[175px] max-h-[240px] overflow-y-auto">
                    {tpl.body}
                  </div>

                  <div className="space-y-2.5">
                    {/* Selected Batch Lock / Ready Status */}
                    {selectedBatch && (
                      <div>
                        {cooldown.locked ? (
                          <div className="flex items-center justify-between rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1.5 text-[11px] text-rose-200">
                            <span className="inline-flex items-center gap-1.5 font-medium">
                              <Lock className="h-3.5 w-3.5 text-rose-400" />
                              Locked for {selectedBatch.name}
                            </span>
                            <span className="font-mono font-semibold">
                              {cooldown.daysLeft}d left
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Ready for {selectedBatch.name}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Batches currently in 21d cooldown */}
                    {recentBatches.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        {recentBatches.map(({ batch, daysLeft }) => (
                          <span
                            key={batch.id}
                            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px]"
                            style={{
                              borderColor: `${batch.color}55`,
                              backgroundColor: `${batch.color}18`,
                              color: batch.color,
                            }}
                          >
                            {batch.name}: {daysLeft}d
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Last Used & Total Usage */}
                    <div className="flex items-center justify-between text-[11px] text-zinc-400 pt-1">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-zinc-500" />
                        Last: <strong className="text-zinc-200">{formatShortDate(tpl.last_used_at)}</strong>
                      </span>
                      <span className="flex items-center gap-2">
                        {vars.length > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-yellow-300">
                            <Sparkles className="h-3 w-3" />
                            {vars.length}
                          </span>
                        )}
                        <span>
                          Used: <strong className="text-zinc-200">{tpl.total_used}x</strong>
                        </span>
                      </span>
                    </div>

                    {/* Subject & Body Copy Buttons Only (No Copy All) */}
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-800/70">
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={cooldown.locked}
                        className="min-h-[40px]"
                        onClick={() => handleCopyClick(tpl, "subject")}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Subject
                      </Button>
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={cooldown.locked}
                        className="min-h-[40px]"
                        onClick={() => handleCopyClick(tpl, "body")}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Body
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Template Modal (No Title field) */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editing ? "Edit Email Template" : "New Email Template"}
        description="Choose Normal Email or Follow-up. Use {{company_name}} or {{first_name}} for variables."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <Label>Category</Label>
            <Select
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as "Normal Email" | "Follow-up")
              }
            >
              <option value="Normal Email">Normal Email</option>
              <option value="Follow-up">Follow-up</option>
            </Select>
          </div>

          <div>
            <Label>Subject Line</Label>
            <Input
              required
              placeholder="Quick question about {{company_name}}'s support ops"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>

          <div>
            <Label>Email Body</Label>
            <Textarea
              required
              rows={8}
              placeholder={`Hi {{first_name}},\n\nNoticed {{company_name}} is scaling fast...`}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </div>

          {/* Live Spam-Word Scanner Panel */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-200">
                Live Spam-Word Scanner
              </span>
              <Badge
                variant={
                  liveSpam.risk === "Low"
                    ? "success"
                    : liveSpam.risk === "Medium"
                    ? "warning"
                    : "danger"
                }
              >
                Spam Risk: {liveSpam.risk}
              </Badge>
            </div>

            {liveSpam.matches.length === 0 &&
            liveSpam.exclamationCount === 0 &&
            liveSpam.allCapsWords.length === 0 ? (
              <p className="text-xs text-emerald-400">
                Clean copy! No risky spam trigger words detected.
              </p>
            ) : (
              <div className="text-xs text-amber-300 space-y-1">
                {liveSpam.matches.length > 0 && (
                  <p>
                    Trigger words:{" "}
                    <span className="font-mono text-rose-300">
                      {liveSpam.matches.join(", ")}
                    </span>
                  </p>
                )}
                {liveSpam.exclamationCount > 0 && (
                  <p>Exclamation marks (!): {liveSpam.exclamationCount}</p>
                )}
                {liveSpam.allCapsWords.length > 0 && (
                  <p>ALL CAPS words: {liveSpam.allCapsWords.join(", ")}</p>
                )}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setEditorOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : editing ? "Save Changes" : "Create Template"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Variable Fill & Copy Modal */}
      <Modal
        open={Boolean(fillTarget)}
        onClose={() => setFillTarget(null)}
        title={`Fill Variables — ${fillTarget?.mode === "subject" ? "Subject" : "Body"}`}
        description="Preview and personalize placeholders before copying."
        maxWidthClass="max-w-xl"
      >
        {fillTarget && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {Object.keys(varValues).map((key) => (
                <div key={key}>
                  <Label>{`{{${key}}}`}</Label>
                  <Input
                    placeholder={`Enter ${key}...`}
                    value={varValues[key]}
                    onChange={(e) =>
                      setVarValues((prev) => ({ ...prev, [key]: e.target.value }))
                    }
                  />
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 text-xs text-zinc-300 whitespace-pre-wrap">
              {fillTemplateVariables(
                fillTarget.mode === "subject"
                  ? fillTarget.tpl.subject
                  : fillTarget.tpl.body,
                varValues
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setFillTarget(null)}>
                Cancel
              </Button>
              <Button
                onClick={async () => {
                  const raw =
                    fillTarget.mode === "subject"
                      ? fillTarget.tpl.subject
                      : fillTarget.tpl.body;
                  const filled = fillTemplateVariables(raw, varValues);
                  await recordUsageAndCopy(
                    fillTarget.tpl,
                    filled,
                    fillTarget.mode === "subject" ? "Personalized Subject" : "Personalized Body"
                  );
                  setFillTarget(null);
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy {fillTarget.mode === "subject" ? "Subject" : "Body"}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
