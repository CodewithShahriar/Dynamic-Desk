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
  AlertTriangle,
  Sparkles,
  Clock,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import {
  analyzeSpamRisk,
  extractTemplateVariables,
  fillTemplateVariables,
  formatShortDate,
  getTodayISO,
} from "@/lib/utils";
import type { EmailTemplateWithUsage } from "@/types/database";

const FATIGUE_TODAY_THRESHOLD = 15;
const FATIGUE_7D_THRESHOLD = 50;

export function TemplatesClient({
  initialTemplates,
  initialSearch = "",
  openNewOnMount = false,
}: {
  initialTemplates: EmailTemplateWithUsage[];
  initialSearch?: string;
  openNewOnMount?: boolean;
}) {
  const { toast } = useToast();
  const [templates, setTemplates] = React.useState<EmailTemplateWithUsage[]>(initialTemplates);
  const [search, setSearch] = React.useState(initialSearch);

  // Add/Edit Modal
  const [editorOpen, setEditorOpen] = React.useState(openNewOnMount);
  const [editing, setEditing] = React.useState<EmailTemplateWithUsage | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [title, setTitle] = React.useState("");
  const [category, setCategory] = React.useState("Cold Outreach");
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");

  // Variable Fill & Copy Modal
  const [fillTarget, setFillTarget] = React.useState<EmailTemplateWithUsage | null>(null);
  const [varValues, setVarValues] = React.useState<Record<string, string>>({});

  const liveSpam = React.useMemo(() => analyzeSpamRisk(subject, body), [subject, body]);

  const openAddModal = () => {
    setEditing(null);
    setTitle("");
    setCategory("Cold Outreach");
    setSubject("");
    setBody("");
    setEditorOpen(true);
  };

  const openEditModal = (tpl: EmailTemplateWithUsage) => {
    setEditing(tpl);
    setTitle(tpl.title);
    setCategory(tpl.category);
    setSubject(tpl.subject);
    setBody(tpl.body);
    setEditorOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const supabase = createClient();
      const payload = {
        title: title.trim(),
        category: category.trim() || "Cold Outreach",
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
          { ...data, usage_today: 0, usage_last_7_days: 0 } as EmailTemplateWithUsage,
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
    tpl: EmailTemplateWithUsage,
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
            }
          : t
      )
    );

    toast({ title: `${label} copied & logged`, type: "success" });
  };

  const handleCopyClick = async (
    tpl: EmailTemplateWithUsage,
    mode: "subject" | "body" | "combined"
  ) => {
    const vars = extractTemplateVariables(`${tpl.subject}\n${tpl.body}`);
    if (vars.length > 0 && mode !== "subject") {
      const initial: Record<string, string> = {};
      vars.forEach((v) => {
        initial[v] = "";
      });
      setVarValues(initial);
      setFillTarget(tpl);
      return;
    }

    const text =
      mode === "subject"
        ? tpl.subject
        : mode === "body"
        ? tpl.body
        : `Subject: ${tpl.subject}\n\n${tpl.body}`;
    await recordUsageAndCopy(
      tpl,
      text,
      mode === "subject" ? "Subject" : mode === "body" ? "Body" : "Template"
    );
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
    if (!q) return templates;
    return templates.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.body.toLowerCase().includes(q)
    );
  }, [templates, search]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            Email Template Vault &amp; Spam Guard
          </h1>
          <p className="text-sm text-zinc-400">
            Variable-ready templates with live spam-word scanning and copy fatigue tracking.
          </p>
        </div>

        <Button size="sm" onClick={openAddModal}>
          <Plus className="h-3.5 w-3.5" />
          New Template
        </Button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
        <Input
          placeholder="Search templates by title, category, subject, or body..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-sm font-medium text-zinc-300">No templates yet</p>
          <p className="mt-1 text-xs text-zinc-500">
            Create your first cold email template with variables like{" "}
            <code className="text-indigo-400">{"{{company_name}}"}</code> and{" "}
            <code className="text-indigo-400">{"{{first_name}}"}</code>.
          </p>
          <Button size="sm" className="mt-4" onClick={openAddModal}>
            <Plus className="h-4 w-4" />
            Create Template
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((tpl) => {
            const spam = analyzeSpamRisk(tpl.subject, tpl.body);
            const fatigued =
              tpl.usage_today >= FATIGUE_TODAY_THRESHOLD ||
              tpl.usage_last_7_days >= FATIGUE_7D_THRESHOLD;
            const vars = extractTemplateVariables(`${tpl.subject}\n${tpl.body}`);

            return (
              <Card key={tpl.id} className="flex flex-col justify-between">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <CardTitle className="truncate">{tpl.title}</CardTitle>
                        <Badge variant="outline">{tpl.category}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-zinc-400 truncate">
                        <span className="text-zinc-500">Subject:</span> {tpl.subject}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(tpl)}
                        className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(tpl.id)}
                        className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3">
                  <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/70 p-3 text-xs text-zinc-300 whitespace-pre-wrap line-clamp-4 font-sans">
                    {tpl.body}
                  </div>

                  {/* Badges Row: Spam Risk + Fatigue + Variables */}
                  <div className="flex flex-wrap items-center gap-2">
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
                      Spam Risk: {spam.risk}
                    </Badge>

                    {fatigued && (
                      <Badge variant="warning">
                        <AlertTriangle className="h-3 w-3" />
                        Overused — Vary Copy
                      </Badge>
                    )}

                    {vars.length > 0 && (
                      <Badge variant="purple">
                        <Sparkles className="h-3 w-3" />
                        {vars.length} var{vars.length > 1 ? "s" : ""}
                      </Badge>
                    )}
                  </div>

                  {/* Usage stats */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 pt-1">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      Last used: {formatShortDate(tpl.last_used_at)}
                    </span>
                    <span>
                      Today: <strong className="text-zinc-300">{tpl.usage_today}</strong> · 7d:{" "}
                      <strong className="text-zinc-300">{tpl.usage_last_7_days}</strong>
                    </span>
                  </div>

                  {/* One-click Copy Buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-800/70">
                    <Button
                      size="sm"
                      variant="primary"
                      className="flex-1 min-h-[40px]"
                      onClick={() => handleCopyClick(tpl, "combined")}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {vars.length > 0 ? "Fill & Copy" : "Copy All"}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="min-h-[40px]"
                      onClick={() => handleCopyClick(tpl, "subject")}
                    >
                      Subject
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="min-h-[40px]"
                      onClick={() => handleCopyClick(tpl, "body")}
                    >
                      Body
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Template Modal with Live Spam Scanner */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editing ? "Edit Email Template" : "New Email Template"}
        description="Use {{company_name}} or {{first_name}} for dynamic personalization."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label>Template Title</Label>
              <Input
                required
                placeholder="e.g. Logistics BPO Intro v2"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div>
              <Label>Category</Label>
              <Input
                placeholder="Cold Outreach, Follow-up, Breakup..."
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </div>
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
              rows={7}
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
        title={fillTarget ? `Fill Variables — ${fillTarget.title}` : "Fill Variables"}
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

            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 space-y-2 text-xs">
              <p className="font-semibold text-zinc-200">
                Subject: {fillTemplateVariables(fillTarget.subject, varValues)}
              </p>
              <div className="border-t border-zinc-800/80 pt-2 text-zinc-300 whitespace-pre-wrap">
                {fillTemplateVariables(fillTarget.body, varValues)}
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={() => setFillTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="secondary"
                onClick={async () => {
                  const filledBody = fillTemplateVariables(fillTarget.body, varValues);
                  await recordUsageAndCopy(fillTarget, filledBody, "Personalized Body");
                  setFillTarget(null);
                }}
              >
                Copy Body Only
              </Button>
              <Button
                onClick={async () => {
                  const filledSubject = fillTemplateVariables(fillTarget.subject, varValues);
                  const filledBody = fillTemplateVariables(fillTarget.body, varValues);
                  await recordUsageAndCopy(
                    fillTarget,
                    `Subject: ${filledSubject}\n\n${filledBody}`,
                    "Personalized Template"
                  );
                  setFillTarget(null);
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Subject + Body
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
