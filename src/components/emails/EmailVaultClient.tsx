"use client";

import * as React from "react";
import {
  Plus,
  Search,
  Download,
  Upload,
  Eye,
  EyeOff,
  Copy,
  Check,
  Minus,
  AlertOctagon,
  Ban,
  RotateCcw,
  Pencil,
  Trash2,
  FolderPlus,
  ShieldAlert,
  Flame,
  CheckCircle2,
  GripVertical,
  CalendarCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn, daysSince, formatShortDate, getTodayISO, parseCsv, toCsv } from "@/lib/utils";
import { getBatchFollowUpState, parseBatchCycle } from "@/lib/batch-cycle";
import type { EmailAccountView, EmailBatch, HealthStatus, WarmupStage } from "@/types/database";

const BATCH_COLORS = [
  "#facc15", // Yellow
  "#10b981", // Emerald
  "#f59e0b", // Amber
  "#ec4899", // Pink
  "#06b6d4", // Cyan
  "#8b5cf6", // Violet
  "#f97316", // Orange
  "#3b82f6", // Blue
];

interface RevealedSecrets {
  password: string;
  app_password: string;
}

export function EmailVaultClient({
  initialAccounts,
  initialBatches,
  yesterdayByBatch = {},
  initialWarmupCounts = {},
  initialResponseCounts = {},
  initialResponsesOnly = false,
  initialFollowUpsOnly = false,
  initialBatchId = "all",
  initialSearch = "",
  openNewOnMount = false,
}: {
  initialAccounts: EmailAccountView[];
  initialBatches: EmailBatch[];
  yesterdayByBatch?: Record<string, number>;
  initialWarmupCounts?: Record<string, number>;
  initialResponseCounts?: Record<string, number>;
  initialResponsesOnly?: boolean;
  initialFollowUpsOnly?: boolean;
  initialBatchId?: string;
  initialSearch?: string;
  openNewOnMount?: boolean;
}) {
  const { toast } = useToast();
  const [accounts, setAccounts] = React.useState<EmailAccountView[]>(initialAccounts);
  const [batches, setBatches] = React.useState<EmailBatch[]>(initialBatches);
  const [warmupCounts, setWarmupCounts] = React.useState<Record<string, number>>(initialWarmupCounts);
  const [responseCounts, setResponseCounts] = React.useState<Record<string, number>>(initialResponseCounts);
  const [responsesOnly, setResponsesOnly] = React.useState<boolean>(initialResponsesOnly);
  const [followUpsOnly, setFollowUpsOnly] = React.useState<boolean>(initialFollowUpsOnly);
  const [selectedBatchId, setSelectedBatchId] = React.useState<string>(initialBatchId);
  const [search, setSearch] = React.useState(initialSearch);
  const [healthFilter, setHealthFilter] = React.useState<string>("all");

  // Revealed secrets cache per account id
  const [revealed, setRevealed] = React.useState<Record<string, RevealedSecrets>>({});
  const [visiblePasswordIds, setVisiblePasswordIds] = React.useState<Record<string, boolean>>({});
  const [visibleAppPassIds, setVisibleAppPassIds] = React.useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);

  // Modals
  const [accountModalOpen, setAccountModalOpen] = React.useState(openNewOnMount);
  const [editingAccount, setEditingAccount] = React.useState<EmailAccountView | null>(null);
  const [batchModalOpen, setBatchModalOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [batchBusyId, setBatchBusyId] = React.useState<string | null>(null);
  const [draggingId, setDraggingId] = React.useState<string | null>(null);
  const [dragOverBatchId, setDragOverBatchId] = React.useState<string | null>(null);
  const [copiedEmails, setCopiedEmails] = React.useState<Record<string, number>>({});
  const [nowTs, setNowTs] = React.useState<number>(() => Date.now());

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem("dynamic_desk_copied_emails");
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, number>;
        const now = Date.now();
        const active: Record<string, number> = {};
        for (const [k, exp] of Object.entries(parsed)) {
          if (exp > now) active[k] = exp;
        }
        setCopiedEmails(active);
      }
    } catch {
      // Ignore storage errors
    }

    const timer = setInterval(() => {
      const now = Date.now();
      setNowTs(now);
      setCopiedEmails((prev) => {
        const next: Record<string, number> = {};
        let changed = false;
        for (const [k, exp] of Object.entries(prev)) {
          if (exp > now) next[k] = exp;
          else changed = true;
        }
        if (changed) {
          try {
            localStorage.setItem("dynamic_desk_copied_emails", JSON.stringify(next));
          } catch {
            // Ignore
          }
          return next;
        }
        return prev;
      });
    }, 30000);

    return () => clearInterval(timer);
  }, []);

  // Account Form state
  const [formName, setFormName] = React.useState("");
  const [formEmail, setFormEmail] = React.useState("");
  const [formPassword, setFormPassword] = React.useState("");
  const [formAppPassword, setFormAppPassword] = React.useState("");
  const [formBatchId, setFormBatchId] = React.useState("");
  const [formMasterForwarded, setFormMasterForwarded] = React.useState(false);
  const [formWarmup, setFormWarmup] = React.useState<WarmupStage>("New");
  const [formHealth, setFormHealth] = React.useState<HealthStatus>("Active");
  const [formCreatedDate, setFormCreatedDate] = React.useState(getTodayISO());
  const [formDailyCap, setFormDailyCap] = React.useState("5");
  const [formNotes, setFormNotes] = React.useState("");

  // Batch Form state
  const [batchName, setBatchName] = React.useState("");
  const [batchNumber, setBatchNumber] = React.useState("1");
  const [batchColor, setBatchColor] = React.useState(BATCH_COLORS[0]);

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const openAddModal = () => {
    setEditingAccount(null);
    setFormName("");
    setFormEmail("");
    setFormPassword("");
    setFormAppPassword("");
    setFormBatchId(selectedBatchId !== "all" ? selectedBatchId : "auto");
    setFormMasterForwarded(false);
    setFormWarmup("New");
    setFormHealth("Active");
    setFormCreatedDate(getTodayISO());
    setFormDailyCap("2");
    setFormNotes("");
    setAccountModalOpen(true);
  };

  const openEditModal = (acc: EmailAccountView) => {
    setEditingAccount(acc);
    setFormName(acc.name);
    setFormEmail(acc.email_address);
    setFormPassword("");
    setFormAppPassword("");
    setFormBatchId(acc.batch_id || "");
    setFormMasterForwarded(acc.master_forwarded);
    setFormWarmup(acc.warmup_stage);
    setFormHealth(acc.health_status);
    setFormCreatedDate(acc.account_created_date);
    setFormDailyCap(String(acc.daily_cap));
    setFormNotes(acc.notes || "");
    setAccountModalOpen(true);
  };

  const handleWarmupChange = (stage: string) => {
    const isSuper = stage === "Super";
    setFormWarmup((isSuper ? "Ready" : stage) as WarmupStage);
    if (stage === "New") setFormDailyCap("2");
    else if (stage === "Warming") setFormDailyCap("5");
    else if (stage === "Ready") setFormDailyCap("10");
    else if (stage === "Super") setFormDailyCap("15");
    else if (stage === "Quarantine") setFormDailyCap("2");
  };

  const fetchSecrets = async (id: string): Promise<RevealedSecrets | null> => {
    if (revealed[id]) return revealed[id];
    const res = await fetch(`/api/emails/${id}/reveal`);
    if (!res.ok) {
      toast({ title: "Could not decrypt credentials", type: "error" });
      return null;
    }
    const data = (await res.json()) as RevealedSecrets;
    setRevealed((prev) => ({ ...prev, [id]: data }));
    return data;
  };

  const handleToggleReveal = async (id: string, field: "password" | "app_password") => {
    const isCurrentlyVisible =
      field === "password" ? visiblePasswordIds[id] : visibleAppPassIds[id];
    if (!isCurrentlyVisible) {
      const secrets = await fetchSecrets(id);
      if (!secrets) return;
    }
    if (field === "password") {
      setVisiblePasswordIds((prev) => ({ ...prev, [id]: !prev[id] }));
    } else {
      setVisibleAppPassIds((prev) => ({ ...prev, [id]: !prev[id] }));
    }
  };

  const handleCopySecret = async (id: string, field: "password" | "app_password") => {
    const secrets = await fetchSecrets(id);
    if (!secrets) return;
    const value = field === "password" ? secrets.password : secrets.app_password;
    if (!value) {
      toast({ title: "No credential saved for this field", type: "warning" });
      return;
    }
    await navigator.clipboard.writeText(value);
    const key = `${id}-${field}`;
    setCopiedKey(key);
    toast({
      title: `${field === "password" ? "Password" : "App Password"} copied`,
      type: "success",
    });
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleCopyEmail = async (id: string, email: string) => {
    await navigator.clipboard.writeText(email);
    const expiresAt = Date.now() + 60 * 60 * 1000; // 1 hour
    setNowTs(Date.now());
    setCopiedEmails((prev) => {
      const next = { ...prev, [id]: expiresAt };
      try {
        localStorage.setItem("dynamic_desk_copied_emails", JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
    toast({ title: "Email copied (marked for 1h)", description: email, type: "success" });
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: formName,
        email_address: formEmail,
        batch_id: formBatchId === "auto" ? null : formBatchId || null,
        master_forwarded: formMasterForwarded,
        warmup_stage: formWarmup,
        health_status: formHealth,
        account_created_date: formCreatedDate,
        daily_cap: Number(formDailyCap || 5),
        notes: formNotes,
        ...(formPassword ? { password: formPassword } : {}),
        ...(formAppPassword ? { app_password: formAppPassword } : {}),
      };

      const res = await fetch(
        editingAccount ? `/api/emails/${editingAccount.id}` : "/api/emails",
        {
          method: editingAccount ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to save account");
      }

      const saved = (await res.json()) as EmailAccountView;
      if (editingAccount) {
        setAccounts((prev) => prev.map((a) => (a.id === saved.id ? saved : a)));
        // Clear cached decrypted secrets if updated
        if (formPassword || formAppPassword) {
          setRevealed((prev) => {
            const copy = { ...prev };
            delete copy[saved.id];
            return copy;
          });
        }
        toast({ title: "Account updated", type: "success" });
      } else {
        setAccounts((prev) => [...prev, saved]);
        const batchesRes = await fetch("/api/batches");
        if (batchesRes.ok) {
          setBatches((await batchesRes.json()) as EmailBatch[]);
        }
        toast({ title: "Account added to Vault", type: "success" });
      }
      setAccountModalOpen(false);
    } catch (err) {
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "Failed to save",
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRowAction = async (
    acc: EmailAccountView,
    action: "increment" | "decrement" | "quarantine_bounce" | "disable" | "reactivate"
  ) => {
    try {
      const res = await fetch(`/api/emails/${acc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Action failed");
      }
      const updated = (await res.json()) as EmailAccountView;
      setAccounts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));

      if (action === "quarantine_bounce") {
        toast({
          title: "Moved to Quarantine",
          description: `${acc.email_address} marked Bounced`,
          type: "warning",
        });
      } else if (action === "disable") {
        toast({
          title: "Account Disabled",
          description: `${acc.email_address} locked from sending`,
          type: "error",
        });
      } else if (action === "reactivate") {
        toast({ title: "Account Reactivated", type: "success" });
      }
    } catch (err) {
      toast({
        title: "Action failed",
        description: err instanceof Error ? err.message : "Error",
        type: "error",
      });
    }
  };

  const handleBatchCounter = (
    batchId: string,
    action: "increment" | "decrement"
  ) => {
    const batchObj = batchMap.get(batchId);
    const fuState = getBatchFollowUpState(parseBatchCycle(batchObj?.description));
    if (action === "increment" && fuState.followUpOnlyToday) {
      toast({
        title: "Follow-up Only Today",
        description: "Complete or skip the due follow-up before sending new emails.",
        type: "warning",
      });
      return;
    }

    // Instant Optimistic UI Update (0ms lag, supports rapid clicking)
    setAccounts((prev) => {
      const batchActive = prev.filter(
        (a) => a.batch_id === batchId && a.health_status === "Active"
      );
      if (batchActive.length === 0) return prev;

      if (action === "increment") {
        const target =
          batchActive.find((a) => a.sent_today < a.daily_cap) || batchActive[0];
        return prev.map((a) =>
          a.id === target.id ? { ...a, sent_today: a.sent_today + 1 } : a
        );
      } else {
        const target = [...batchActive].reverse().find((a) => a.sent_today > 0);
        if (!target) return prev;
        return prev.map((a) =>
          a.id === target.id ? { ...a, sent_today: Math.max(0, a.sent_today - 1) } : a
        );
      }
    });

    // Fire-and-forget server sync without blocking UI
    fetch(`/api/batches/${batchId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    })
      .then(async (res) => {
        if (!res.ok) {
          const err = await res.json();
          toast({
            title: "Batch counter error",
            description: err.error || "Sync failed",
            type: "error",
          });
          return;
        }
        const data = await res.json();
        if (data.updatedBatch) {
          const ub = data.updatedBatch as EmailBatch;
          setBatches((prev) => prev.map((b) => (b.id === ub.id ? ub : b)));
        }
      })
      .catch(() => {
        toast({ title: "Network error syncing counter", type: "error" });
      });
  };

  const handleBatchSetTotal = async (batchId: string, nextTotal: number) => {
    const safeTotal = Math.max(0, Math.floor(nextTotal || 0));
    const batchObj = batchMap.get(batchId);
    const fuState = getBatchFollowUpState(parseBatchCycle(batchObj?.description));
    if (safeTotal > 0 && fuState.followUpOnlyToday) {
      toast({
        title: "Follow-up Only Today",
        description: "Complete or skip the due follow-up before sending new emails.",
        type: "warning",
      });
      return;
    }

    // Optimistic distribution across active accounts in batch
    setAccounts((prev) => {
      const batchActive = prev.filter(
        (a) => a.batch_id === batchId && a.health_status === "Active"
      );
      if (batchActive.length === 0) return prev;

      let remaining = safeTotal;
      const updatesMap = new Map<string, number>();
      for (let i = 0; i < batchActive.length; i++) {
        const acc = batchActive[i];
        const assigned =
          i === batchActive.length - 1
            ? remaining
            : Math.min(remaining, Math.max(0, acc.daily_cap));
        remaining -= assigned;
        updatesMap.set(acc.id, assigned);
      }

      return prev.map((a) =>
        updatesMap.has(a.id) ? { ...a, sent_today: updatesMap.get(a.id)! } : a
      );
    });

    try {
      const res = await fetch(`/api/batches/${batchId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_total", total: safeTotal }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to set batch counter");
      }
      const data = await res.json();
      if (data.updatedBatch) {
        const ub = data.updatedBatch as EmailBatch;
        setBatches((prev) => prev.map((b) => (b.id === ub.id ? ub : b)));
      }
      toast({ title: `Batch counter set to ${safeTotal}`, type: "success" });
    } catch (err) {
      toast({
        title: "Batch counter error",
        description: err instanceof Error ? err.message : "Error",
        type: "error",
      });
    }
  };

  const handleBatchCycleAction = async (
    batchId: string,
    action: "start_cycle" | "complete_fu1" | "skip_fu1" | "complete_fu2" | "reset_cycle"
  ) => {
    setBatchBusyId(batchId);
    try {
      const res = await fetch(`/api/batches/${batchId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw new Error("Failed to update follow-up cycle");
      const data = await res.json();
      if (data.updatedBatch) {
        const ub = data.updatedBatch as EmailBatch;
        setBatches((prev) => prev.map((b) => (b.id === ub.id ? ub : b)));
      }
      const msgMap = {
        start_cycle: "3-day & 7-day follow-up cycle started",
        complete_fu1: "1st Follow-up marked Done",
        skip_fu1: "1st Follow-up skipped (Optional)",
        complete_fu2: "2nd Follow-up completed! Cycle finished.",
        reset_cycle: "Batch cycle reset",
      };
      toast({ title: msgMap[action], type: "success" });
    } catch (err) {
      toast({
        title: "Follow-up update failed",
        description: err instanceof Error ? err.message : "Error",
        type: "error",
      });
    } finally {
      setBatchBusyId(null);
    }
  };

  const handleWarmupTick = async (acc: EmailAccountView) => {
    const res = await fetch(`/api/emails/${acc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "warmup_tick" }),
    });
    if (res.ok) {
      const updated = (await res.json()) as EmailAccountView;
      setAccounts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      setWarmupCounts((prev) => ({
        ...prev,
        [acc.id]: (prev[acc.id] || 0) + 1,
      }));
      toast({
        title: "+1 Warm-up logged",
        description: `${acc.email_address} (${(warmupCounts[acc.id] || 0) + 1} total)`,
        type: "success",
      });
    }
  };

  const handlePromoteReady = async (acc: EmailAccountView) => {
    const res = await fetch(`/api/emails/${acc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "promote_ready" }),
    });
    if (res.ok) {
      const updated = (await res.json()) as EmailAccountView;
      setAccounts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      toast({
        title: "Promoted to Ready (25/day)",
        description: acc.email_address,
        type: "success",
      });
    }
  };

  const handleStageChange = async (acc: EmailAccountView, stage: WarmupStage) => {
    const res = await fetch(`/api/emails/${acc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ warmup_stage: stage }),
    });
    if (res.ok) {
      const updated = (await res.json()) as EmailAccountView;
      setAccounts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      toast({ title: `Stage updated to ${stage}`, type: "success" });
    }
  };

  const handleLogResponse = async (acc: EmailAccountView) => {
    const res = await fetch(`/api/emails/${acc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "log_response", kind: "Appointment / Response" }),
    });
    if (res.ok) {
      const nextCount = (responseCounts[acc.id] || 0) + 1;
      setResponseCounts((prev) => ({
        ...prev,
        [acc.id]: nextCount,
      }));
      toast({
        title: "Appointment / Response logged",
        description: `${acc.email_address} (${nextCount} total)`,
        type: "success",
      });
    } else {
      toast({ title: "Could not log response", type: "error" });
    }
  };

  const handleSetMasterForward = async (acc: EmailAccountView, nextVal: boolean) => {
    const res = await fetch(`/api/emails/${acc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ master_forwarded: nextVal }),
    });
    if (res.ok) {
      const updated = (await res.json()) as EmailAccountView;
      setAccounts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      toast({
        title: `Master Fwd: ${nextVal ? "Yes" : "No"}`,
        description: acc.email_address,
        type: "success",
      });
    }
  };

  const handleDeleteAccount = async (id: string) => {
    if (!confirm("Delete this email account permanently?")) return;
    const res = await fetch(`/api/emails/${id}`, { method: "DELETE" });
    if (res.ok) {
      setAccounts((prev) => prev.filter((a) => a.id !== id));
      toast({ title: "Account deleted", type: "info" });
    }
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: batchName,
          batch_number: Number(batchNumber),
          color: batchColor,
        }),
      });
      if (!res.ok) throw new Error("Failed to create batch");
      const created = (await res.json()) as EmailBatch;
      setBatches((prev) => [...prev, created].sort((a, b) => a.batch_number - b.batch_number));
      setBatchModalOpen(false);
      setBatchName("");
      toast({ title: `Created ${created.name}`, type: "success" });
    } catch {
      toast({ title: "Failed to create batch", type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "name",
      "email_address",
      "batch_name",
      "master_forwarded",
      "warmup_stage",
      "health_status",
      "account_created_date",
      "daily_cap",
      "sent_today",
      "bounce_count",
      "notes",
    ];
    const batchMap = new Map(batches.map((b) => [b.id, b.name]));
    const rows = filteredAccounts.map((a) => [
      a.name,
      a.email_address,
      a.batch_id ? batchMap.get(a.batch_id) || "" : "",
      a.master_forwarded ? "Yes" : "No",
      a.warmup_stage,
      a.health_status,
      a.account_created_date,
      a.daily_cap,
      a.sent_today,
      a.bounce_count,
      a.notes || "",
    ]);
    const csv = toCsv(headers, rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dynamic-desk-emails-${getTodayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "CSV exported", type: "success" });
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseCsv(text);
    if (parsed.length === 0) {
      toast({ title: "No valid rows found in CSV", type: "warning" });
      return;
    }

    const payload = parsed
      .map((r) => {
        const emailVal = (
          r.email_address ||
          r.email ||
          r.email_id ||
          r.mail ||
          ""
        ).trim();
        const nameVal = (r.name || r.sender_name || r.full_name || "").trim();
        const passVal = r.password || r.pass || r.pw || "";
        const appPassVal = r.app_password || r.app_pass || r.app_pw || r.app || "";

        const rawFwd = (r.master_forwarded || "").trim().toLowerCase();
        const masterForwarded =
          rawFwd === "" ? true : ["yes", "true", "1"].includes(rawFwd);
        const warmupStage = (["New", "Warming", "Ready", "Quarantine"].includes(r.warmup_stage)
          ? r.warmup_stage
          : "Ready") as WarmupStage;

        return {
          name: nameVal || (emailVal ? emailVal.split("@")[0] : ""),
          email_address: emailVal,
          password: passVal,
          app_password: appPassVal,
          batch_id: selectedBatchId !== "all" ? selectedBatchId : null,
          master_forwarded: masterForwarded,
          warmup_stage: warmupStage,
          health_status: (["Active", "Bounced", "Disabled"].includes(r.health_status)
            ? r.health_status
            : "Active") as HealthStatus,
          account_created_date: r.account_created_date || getTodayISO(),
          daily_cap: r.daily_cap
            ? Number(r.daily_cap)
            : warmupStage === "Ready"
            ? 10
            : warmupStage === "Warming"
            ? 5
            : 2,
          notes: r.notes || "",
        };
      })
      .filter((r) => r.email_address);

    if (payload.length === 0) {
      toast({
        title: "No email column found in CSV",
        description: "Include an Email / email_address column header.",
        type: "warning",
      });
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    const res = await fetch("/api/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      const result = await res.json();
      const inserted = (Array.isArray(result) ? result : result.inserted || []) as EmailAccountView[];
      const skippedCount = Array.isArray(result) ? 0 : Number(result.skippedCount || 0);
      if (inserted.length > 0) {
        setAccounts((prev) => [...prev, ...inserted]);
        const batchesRes = await fetch("/api/batches");
        if (batchesRes.ok) {
          setBatches((await batchesRes.json()) as EmailBatch[]);
        }
      }
      toast({
        title: `Imported ${inserted.length} accounts`,
        description:
          skippedCount > 0 ? `${skippedCount} duplicate emails skipped.` : undefined,
        type: inserted.length > 0 ? "success" : "warning",
      });
    } else {
      const err = await res.json();
      toast({ title: "Import failed", description: err.error, type: "error" });
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const batchMap = React.useMemo(() => new Map(batches.map((b) => [b.id, b])), [batches]);

  const dueFollowUpBatchIds = React.useMemo(() => {
    const set = new Set<string>();
    for (const b of batches) {
      const fu = getBatchFollowUpState(parseBatchCycle(b.description));
      if (fu.followUpOnlyToday) set.add(b.id);
    }
    return set;
  }, [batches]);

  const filteredAccounts = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((a) => {
      if (selectedBatchId !== "all" && a.batch_id !== selectedBatchId) return false;
      if (healthFilter !== "all" && a.health_status !== healthFilter) return false;
      if (responsesOnly && (responseCounts[a.id] || 0) === 0) return false;
      if (followUpsOnly && (!a.batch_id || !dueFollowUpBatchIds.has(a.batch_id))) return false;
      if (q) {
        return (
          a.name.toLowerCase().includes(q) ||
          a.email_address.toLowerCase().includes(q) ||
          (a.notes || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [accounts, selectedBatchId, healthFilter, search, responsesOnly, responseCounts, followUpsOnly, dueFollowUpBatchIds]);

  const totalResponsesCount = React.useMemo(
    () => Object.values(responseCounts).reduce((s, n) => s + n, 0),
    [responseCounts]
  );

  const handleMoveToBatch = async (accountId: string, targetBatchId: string) => {
    const acc = accounts.find((a) => a.id === accountId);
    if (!acc) return;

    if (targetBatchId === "__disabled__") {
      if (acc.health_status === "Disabled") return;
      await handleRowAction(acc, "disable");
      return;
    }

    const nextBatchId = targetBatchId === "__unassigned__" ? null : targetBatchId;
    if (acc.batch_id === nextBatchId && acc.health_status !== "Disabled") return;

    const payload: Record<string, unknown> = { batch_id: nextBatchId };
    if (acc.health_status === "Disabled") {
      payload.health_status = "Active";
    }

    const res = await fetch(`/api/emails/${accountId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      const updated = (await res.json()) as EmailAccountView;
      setAccounts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      const targetName =
        nextBatchId ? batchMap.get(nextBatchId)?.name || "Batch" : "Unassigned";
      toast({
        title: `Moved to ${targetName}`,
        description: updated.email_address,
        type: "success",
      });
    } else {
      toast({ title: "Could not move email", type: "error" });
    }
  };

  const groupedBatches = React.useMemo(() => {
    const groups: Array<{
      id: string;
      name: string;
      color: string;
      batchNumber: number;
      items: EmailAccountView[];
      sentToday: number;
      dailyCap: number;
    }> = [];

    const disabledItems: EmailAccountView[] = [];
    const byBatch = new Map<string, EmailAccountView[]>();

    for (const acc of filteredAccounts) {
      if (acc.health_status === "Disabled") {
        disabledItems.push(acc);
        continue;
      }
      const key = acc.batch_id || "__unassigned__";
      const list = byBatch.get(key) || [];
      list.push(acc);
      byBatch.set(key, list);
    }

    for (const b of batches) {
      const items = byBatch.get(b.id) || [];
      const showEmptyForDrop = Boolean(draggingId) && selectedBatchId === "all";
      if (items.length > 0 || showEmptyForDrop) {
        const sentToday = items.reduce((s, a) => s + a.sent_today, 0);
        const dailyCap = items
          .filter((a) => a.health_status === "Active")
          .reduce((s, a) => s + a.daily_cap, 0);
        groups.push({
          id: b.id,
          name: b.name,
          color: b.color,
          batchNumber: b.batch_number,
          items,
          sentToday,
          dailyCap,
        });
      }
    }

    const unassigned = byBatch.get("__unassigned__");
    if (unassigned && unassigned.length > 0) {
      const sentToday = unassigned.reduce((s, a) => s + a.sent_today, 0);
      const dailyCap = unassigned
        .filter((a) => a.health_status === "Active")
        .reduce((s, a) => s + a.daily_cap, 0);
      groups.push({
        id: "__unassigned__",
        name: "Unassigned",
        color: "#71717a",
        batchNumber: 9998,
        items: unassigned,
        sentToday,
        dailyCap,
      });
    }

    if (disabledItems.length > 0 || Boolean(draggingId)) {
      groups.push({
        id: "__disabled__",
        name: "Disabled / Locked",
        color: "#f43f5e",
        batchNumber: 9999,
        items: disabledItems,
        sentToday: 0,
        dailyCap: 0,
      });
    }

    return groups;
  }, [filteredAccounts, batches, draggingId, selectedBatchId]);

  const totalSentToday = filteredAccounts.reduce((s, a) => s + a.sent_today, 0);
  const totalDailyCap = filteredAccounts
    .filter((a) => a.health_status === "Active")
    .reduce((s, a) => s + a.daily_cap, 0);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            Email Vault &amp; Health Tracker
          </h1>
          <p className="text-sm text-zinc-400">
            {filteredAccounts.length} accounts shown · {totalSentToday} / {totalDailyCap} sent today
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            onChange={handleImportCsv}
            className="hidden"
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5" />
            Import CSV
          </Button>
          <Button size="sm" variant="outline" onClick={handleExportCsv}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setBatchNumber(String(batches.length + 1));
              setBatchName(`Batch ${batches.length + 1}`);
              setBatchModalOpen(true);
            }}
          >
            <FolderPlus className="h-3.5 w-3.5" />
            New Batch
          </Button>
          <Button size="sm" variant="primary" onClick={openAddModal}>
            <Plus className="h-3.5 w-3.5" />
            Add Email
          </Button>
        </div>
      </div>

      {/* Batch Filter Tabs + Responses Filter Badge */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => {
            setSelectedBatchId("all");
            setResponsesOnly(false);
            setFollowUpsOnly(false);
          }}
          className={cn(
            "shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
            selectedBatchId === "all" && !responsesOnly && !followUpsOnly
              ? "border-yellow-400/50 bg-yellow-400/15 text-yellow-300"
              : "border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:text-zinc-200"
          )}
        >
          All Batches ({accounts.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setFollowUpsOnly((v) => !v);
            setResponsesOnly(false);
          }}
          className={cn(
            "shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
            followUpsOnly
              ? "border-amber-500/60 bg-amber-500/20 text-amber-300"
              : dueFollowUpBatchIds.size > 0
              ? "border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
              : "border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:text-zinc-200"
          )}
        >
          <Flame className="h-3.5 w-3.5" />
          Follow-ups Due ({dueFollowUpBatchIds.size})
        </button>
        <button
          type="button"
          onClick={() => {
            setResponsesOnly((v) => !v);
            setFollowUpsOnly(false);
          }}
          className={cn(
            "shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
            responsesOnly
              ? "border-emerald-500/60 bg-emerald-500/20 text-emerald-300"
              : "border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:text-emerald-300"
          )}
        >
          <CalendarCheck className="h-3.5 w-3.5" />
          Responses / Appts ({totalResponsesCount})
        </button>
        {batches.map((b) => {
          const count = accounts.filter((a) => a.batch_id === b.id).length;
          const active = selectedBatchId === b.id;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => setSelectedBatchId(b.id)}
              className={cn(
                "shrink-0 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                active
                  ? "border-zinc-500 bg-zinc-800 text-zinc-100"
                  : "border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:text-zinc-200"
              )}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: b.color }}
              />
              {b.name} ({count}/10 · {accounts.filter((a) => a.batch_id === b.id).reduce((s, a) => s + a.sent_today, 0)} sent)
            </button>
          );
        })}
      </div>

      {/* Search & Health Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
          <Input
            placeholder="Search by name, email address, or notes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select
          value={healthFilter}
          onChange={(e) => setHealthFilter(e.target.value)}
          className="sm:w-44"
        >
          <option value="all">All Health Status</option>
          <option value="Active">Active</option>
          <option value="Bounced">Bounced</option>
          <option value="Disabled">Disabled</option>
        </Select>
      </div>

      {/* Empty State */}
      {filteredAccounts.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-sm font-medium text-zinc-300">No email accounts found</p>
          <p className="mt-1 text-xs text-zinc-500">
            Add an email account manually or import a CSV with columns: name, email_address, password, app_password.
          </p>
          <Button size="sm" className="mt-4" onClick={openAddModal}>
            <Plus className="h-4 w-4" />
            Add First Account
          </Button>
        </Card>
      ) : (
        <div className="space-y-6">
          {groupedBatches.map((group) => {
            const batchPct =
              group.dailyCap > 0
                ? Math.min(100, Math.round((group.sentToday / group.dailyCap) * 100))
                : 0;
            const batchDone = group.dailyCap > 0 && group.sentToday >= group.dailyCap;
            const usedYesterday = yesterdayByBatch[group.id] || 0;
            const isActiveBatch = group.id !== "__unassigned__" && group.id !== "__disabled__";
            const batchObj = isActiveBatch ? batchMap.get(group.id) : undefined;
            const cycle = parseBatchCycle(batchObj?.description);
            const fuState = getBatchFollowUpState(cycle);
            const restToday = isActiveBatch && usedYesterday > 0 && group.sentToday === 0;

            return (
              <div
                key={group.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverBatchId !== group.id) {
                    setDragOverBatchId(group.id);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverBatchId === group.id) {
                    setDragOverBatchId(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const droppedId = e.dataTransfer.getData("text/plain") || draggingId;
                  setDragOverBatchId(null);
                  setDraggingId(null);
                  if (droppedId) {
                    handleMoveToBatch(droppedId, group.id);
                  }
                }}
                className={cn(
                  "rounded-2xl border border-zinc-800/80 overflow-hidden bg-zinc-900/40 transition-all",
                  dragOverBatchId === group.id && "ring-2 ring-yellow-400/80 bg-yellow-950/20"
                )}
                style={{ borderLeftWidth: "4px", borderLeftColor: group.color }}
              >
                {/* Batch Header with Daily Counter */}
                <div
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 border-b border-zinc-800/80"
                  style={{ backgroundColor: `${group.color}14` }}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{ backgroundColor: group.color }}
                    />
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-sm font-bold text-zinc-100">{group.name}</h2>
                        <span className="rounded-full bg-zinc-950/70 border border-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-300">
                          {group.items.length} / 10 emails
                        </span>
                        {fuState.followUpOnlyToday ? (
                          <Badge variant="danger">Follow-up Only Today (Sending Locked)</Badge>
                        ) : batchDone ? (
                          <Badge variant="success">Batch Done</Badge>
                        ) : restToday ? (
                          <Badge variant="warning">Rest Today (Used Yesterday)</Badge>
                        ) : isActiveBatch ? (
                          <Badge variant="success">Ready Today</Badge>
                        ) : null}
                      </div>
                      {isActiveBatch && !fuState.active && group.sentToday > 0 && (
                        <div className="mt-1.5">
                          <button
                            type="button"
                            onClick={() => handleBatchCycleAction(group.id, "start_cycle")}
                            className="inline-flex items-center gap-1.5 rounded-md border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-medium text-indigo-300 hover:bg-indigo-500/25 cursor-pointer"
                          >
                            + Schedule 3d &amp; 7d Follow-ups from Today
                          </button>
                        </div>
                      )}
                      {isActiveBatch && fuState.active && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5",
                              fuState.fu1Due
                                ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                                : cycle?.fu1_status === "done"
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                                : "border-zinc-800 bg-zinc-950/60 text-zinc-400"
                            )}
                          >
                            1st Follow-up (Opt · {formatShortDate(fuState.fu1Date)}):{" "}
                            <strong className="uppercase">{cycle?.fu1_status}</strong>
                            {cycle?.fu1_status === "pending" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleBatchCycleAction(group.id, "complete_fu1")}
                                  className="ml-1 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                                >
                                  Done
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleBatchCycleAction(group.id, "skip_fu1")}
                                  className="rounded bg-zinc-700 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-200 hover:bg-zinc-600 cursor-pointer"
                                >
                                  Skip
                                </button>
                              </>
                            )}
                          </span>
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5",
                              fuState.fu2Due
                                ? "border-rose-500/50 bg-rose-500/20 text-rose-200"
                                : "border-zinc-800 bg-zinc-950/60 text-zinc-400"
                            )}
                          >
                            2nd Follow-up (Mandatory · {formatShortDate(fuState.fu2Date)}):{" "}
                            <strong className="uppercase">{cycle?.fu2_status}</strong>
                            {cycle?.fu2_status === "pending" && (
                              <button
                                type="button"
                                onClick={() => handleBatchCycleAction(group.id, "complete_fu2")}
                                className="ml-1 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                              >
                                Done
                              </button>
                            )}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Batch Daily Usage Counter (Segmented Control + Progress) */}
                  <div className="flex flex-wrap items-center justify-between sm:justify-end gap-4">
                    <div className="flex items-center gap-3">
                      <div>
                        <p className="text-[11px] font-medium text-zinc-400">
                          {isActiveBatch ? `Yesterday: ${usedYesterday} sent · ` : ""}Today
                        </p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="font-mono text-xs font-bold text-zinc-100">
                            {group.sentToday} / {group.dailyCap}
                          </span>
                          <span className="text-[11px] text-zinc-400">({batchPct}%)</span>
                        </div>
                      </div>
                      <div className="w-20 sm:w-28 h-2 rounded-full bg-zinc-950/80 overflow-hidden border border-zinc-800">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${batchPct}%`, backgroundColor: group.color }}
                        />
                      </div>
                    </div>

                    {group.id !== "__unassigned__" && group.id !== "__disabled__" && (
                      <div className="inline-flex items-center rounded-xl border border-zinc-700/80 bg-zinc-950/90 p-1 shadow-inner">
                        <button
                          type="button"
                          disabled={group.sentToday <= 0}
                          onClick={() => handleBatchCounter(group.id, "decrement")}
                          title="Decrease batch counter by 1"
                          className="inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-lg text-zinc-300 hover:bg-zinc-800 hover:text-white active:scale-95 disabled:opacity-35 transition-transform cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          key={`${group.id}-${group.sentToday}`}
                          type="number"
                          min={0}
                          defaultValue={group.sentToday}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.currentTarget.blur();
                            }
                          }}
                          onBlur={(e) => {
                            const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                            if (val !== group.sentToday) {
                              handleBatchSetTotal(group.id, val);
                            }
                          }}
                          title="Type number manually & press Enter"
                          className="w-12 bg-transparent text-center font-mono text-xs font-semibold text-zinc-100 focus:bg-zinc-900 focus:outline-none focus:ring-1 focus:ring-yellow-400/60 rounded py-1 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <button
                          type="button"
                          disabled={fuState.followUpOnlyToday}
                          onClick={() => handleBatchCounter(group.id, "increment")}
                          title={
                            fuState.followUpOnlyToday
                              ? "Follow-up due today — new outreach locked"
                              : "Log +1 sent for this batch"
                          }
                          className="inline-flex h-9 px-3 sm:h-8 items-center gap-1 rounded-lg bg-yellow-400 text-xs font-semibold text-zinc-950 hover:bg-yellow-300 active:scale-95 disabled:opacity-40 transition-transform cursor-pointer shadow-sm"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>1</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Desktop Spreadsheet Table */}
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full table-fixed text-left text-xs">
                    <thead className="border-b border-zinc-800/80 bg-zinc-950/50 text-zinc-400">
                      <tr>
                        <th className="w-[12%] px-3 py-2.5 font-medium">Sender</th>
                        <th className="w-[26%] px-3 py-2.5 font-medium">Email ID</th>
                        <th className="w-[15%] px-3 py-2.5 font-medium">Credentials</th>
                        <th className="w-[9%] px-3 py-2.5 font-medium">Master Fwd</th>
                        <th className="w-[14%] px-3 py-2.5 font-medium">Warm-up / Age</th>
                        <th className="w-[9%] px-3 py-2.5 font-medium">Health</th>
                        <th className="w-[15%] px-3 py-2.5 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/60">
                      {group.items.map((acc) => {
                        const ageDays = daysSince(acc.account_created_date);
                        const needsWarmup =
                          acc.warmup_stage === "New" ||
                          acc.warmup_stage === "Warming" ||
                          ageDays < 14;
                        const doneForToday =
                          acc.health_status === "Active" && acc.sent_today >= acc.daily_cap;
                        const isDisabled = acc.health_status === "Disabled";
                        const sec = revealed[acc.id];
                        const showPw = visiblePasswordIds[acc.id];
                        const showApp = visibleAppPassIds[acc.id];
                        const isCopiedRecently = (copiedEmails[acc.id] || 0) > nowTs;

                        return (
                          <tr
                            key={acc.id}
                            style={{
                              backgroundColor:
                                !doneForToday && !isDisabled
                                  ? `${group.color}0c`
                                  : undefined,
                            }}
                            className={cn(
                              "transition-colors hover:bg-zinc-900/70",
                              doneForToday && "bg-emerald-950/20",
                              isDisabled && "opacity-65 bg-zinc-950/60",
                              draggingId === acc.id && "opacity-40"
                            )}
                          >
                            <td className="px-3 py-3">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  draggable
                                  onDragStart={(e) => {
                                    e.dataTransfer.setData("text/plain", acc.id);
                                    setDraggingId(acc.id);
                                  }}
                                  onDragEnd={() => {
                                    setDraggingId(null);
                                    setDragOverBatchId(null);
                                  }}
                                  title="Drag to move to another batch"
                                  className="text-zinc-600 hover:text-zinc-300 cursor-grab active:cursor-grabbing shrink-0"
                                >
                                  <GripVertical className="h-4 w-4" />
                                </span>
                                <span
                                  title={acc.name}
                                  className="truncate text-xs font-medium text-zinc-200 select-text"
                                >
                                  {acc.name}
                                </span>
                              </div>
                            </td>

                            <td className="px-3 py-3">
                              <div
                                className={cn(
                                  "flex w-68 max-w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 transition-colors min-w-0",
                                  isCopiedRecently
                                    ? "border-rose-500/60 bg-rose-500/20"
                                    : "border-yellow-400/25 bg-yellow-400/10"
                                )}
                              >
                                <span
                                  className={cn(
                                    "font-mono text-[13px] font-semibold truncate select-text",
                                    isCopiedRecently ? "text-rose-200" : "text-yellow-200"
                                  )}
                                >
                                  {acc.email_address}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyEmail(acc.id, acc.email_address)}
                                  title="Copy email"
                                  className={cn(
                                    "shrink-0 cursor-pointer",
                                    isCopiedRecently
                                      ? "text-rose-300 hover:text-white"
                                      : "text-yellow-300/70 hover:text-white"
                                  )}
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>

                            <td className="px-3 py-3 space-y-1">
                              {/* Password */}
                              <div className="flex items-center gap-1.5">
                                <span className="w-8 text-[10px] text-zinc-500">PW:</span>
                                <span className="font-mono text-[11px] text-zinc-300">
                                  {!acc.has_password
                                    ? "—"
                                    : showPw && sec
                                    ? sec.password || "—"
                                    : "••••••••"}
                                </span>
                                {acc.has_password && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleToggleReveal(acc.id, "password")}
                                      className="p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                                      title={showPw ? "Hide" : "Reveal"}
                                    >
                                      {showPw ? (
                                        <EyeOff className="h-3 w-3" />
                                      ) : (
                                        <Eye className="h-3 w-3" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleCopySecret(acc.id, "password")}
                                      className="p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                                      title="Copy password"
                                    >
                                      {copiedKey === `${acc.id}-password` ? (
                                        <Check className="h-3 w-3 text-emerald-400" />
                                      ) : (
                                        <Copy className="h-3 w-3" />
                                      )}
                                    </button>
                                  </>
                                )}
                              </div>
                              {/* App Password */}
                              <div className="flex items-center gap-1.5">
                                <span className="w-8 text-[10px] text-zinc-500">APP:</span>
                                <span className="font-mono text-[11px] text-zinc-300">
                                  {!acc.has_app_password
                                    ? "—"
                                    : showApp && sec
                                    ? sec.app_password || "—"
                                    : "••••••••"}
                                </span>
                                {acc.has_app_password && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleToggleReveal(acc.id, "app_password")}
                                      className="p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                                      title={showApp ? "Hide" : "Reveal"}
                                    >
                                      {showApp ? (
                                        <EyeOff className="h-3 w-3" />
                                      ) : (
                                        <Eye className="h-3 w-3" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleCopySecret(acc.id, "app_password")}
                                      className="p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                                      title="Copy app password"
                                    >
                                      {copiedKey === `${acc.id}-app_password` ? (
                                        <Check className="h-3 w-3 text-emerald-400" />
                                      ) : (
                                        <Copy className="h-3 w-3" />
                                      )}
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>

                            <td className="px-3 py-3">
                              <select
                                value={acc.master_forwarded ? "yes" : "no"}
                                onChange={(e) =>
                                  handleSetMasterForward(acc, e.target.value === "yes")
                                }
                                className={cn(
                                  "rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500/40 transition-colors",
                                  acc.master_forwarded
                                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                                    : "border-zinc-700 bg-zinc-900 text-zinc-300"
                                )}
                              >
                                <option value="yes" className="bg-zinc-950 text-zinc-100">
                                  Yes
                                </option>
                                <option value="no" className="bg-zinc-950 text-zinc-100">
                                  No
                                </option>
                              </select>
                            </td>

                            <td className="px-3 py-3">
                              <div className="flex flex-col gap-1.5 items-start">
                                <div className="flex items-center gap-1.5">
                                  <select
                                    value={
                                      acc.warmup_stage === "Ready" && acc.daily_cap >= 15
                                        ? "Super"
                                        : acc.warmup_stage
                                    }
                                    onChange={(e) =>
                                      handleStageChange(acc, e.target.value as WarmupStage)
                                    }
                                    className={cn(
                                      "rounded-lg border px-2 py-0.5 text-[11px] font-medium cursor-pointer focus:outline-none",
                                      acc.warmup_stage === "Ready" && acc.daily_cap >= 15
                                        ? "border-yellow-400/50 bg-yellow-400/15 text-yellow-200"
                                        : acc.warmup_stage === "Ready"
                                        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                                        : acc.warmup_stage === "Quarantine"
                                        ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                                        : "border-amber-500/40 bg-amber-500/15 text-amber-300"
                                    )}
                                  >
                                    <option value="New" className="bg-zinc-950 text-zinc-100">
                                      New (2)
                                    </option>
                                    <option value="Warming" className="bg-zinc-950 text-zinc-100">
                                      Warming (5)
                                    </option>
                                    <option value="Ready" className="bg-zinc-950 text-zinc-100">
                                      Ready (10)
                                    </option>
                                    <option value="Super" className="bg-zinc-950 text-zinc-100">
                                      Super (15)
                                    </option>
                                    <option value="Quarantine" className="bg-zinc-950 text-zinc-100">
                                      Quarantine
                                    </option>
                                  </select>
                                  {(acc.warmup_stage === "New" || acc.warmup_stage === "Warming") && (
                                    <button
                                      type="button"
                                      onClick={() => handleWarmupTick(acc)}
                                      title="Log +1 Warm-up session"
                                      className="inline-flex items-center gap-0.5 rounded-md border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 hover:bg-amber-500/30 cursor-pointer"
                                    >
                                      +1 Warm
                                    </button>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 text-[10px] text-zinc-500">
                                  <span>{ageDays}d old</span>
                                  <span>·</span>
                                  <span className="text-zinc-300 font-medium">
                                    Warmed: {warmupCounts[acc.id] || 0}x
                                  </span>
                                  {needsWarmup &&
                                    acc.warmup_stage !== "Ready" &&
                                    ((warmupCounts[acc.id] || 0) >= 10 || ageDays >= 14) && (
                                      <button
                                        type="button"
                                        onClick={() => handlePromoteReady(acc)}
                                        className="rounded bg-emerald-600/25 border border-emerald-500/40 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-600/40 cursor-pointer"
                                      >
                                        Promote → Ready
                                      </button>
                                    )}
                                </div>
                              </div>
                            </td>

                            <td className="px-3 py-3">
                              <div className="flex flex-col gap-1 items-start">
                                <Badge
                                  variant={
                                    acc.health_status === "Active"
                                      ? "success"
                                      : acc.health_status === "Bounced"
                                      ? "warning"
                                      : "danger"
                                  }
                                >
                                  {acc.health_status}
                                </Badge>
                                {(responseCounts[acc.id] || 0) > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setResponsesOnly(true)}
                                    className="text-[10px] font-medium text-emerald-400 hover:underline cursor-pointer"
                                  >
                                    {responseCounts[acc.id]} Appt
                                  </button>
                                )}
                                {acc.bounce_count > 0 && (
                                  <span className="text-[10px] text-rose-400">
                                    {acc.bounce_count} bounce{acc.bounce_count > 1 ? "s" : ""}
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="px-3 py-3 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleLogResponse(acc)}
                                  title="Mark Appointment / Response"
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                                >
                                  <CalendarCheck className="h-3.5 w-3.5" />
                                  Appt
                                </button>
                                {acc.health_status === "Active" ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleRowAction(acc, "quarantine_bounce")}
                                      title="Mark Bounced & Quarantine"
                                      className="p-1.5 rounded-lg text-amber-400 hover:bg-amber-500/15 cursor-pointer"
                                    >
                                      <AlertOctagon className="h-4 w-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRowAction(acc, "disable")}
                                      title="Disable & Lock"
                                      className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                                    >
                                      <Ban className="h-4 w-4" />
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <span className="inline-block h-7 w-7" aria-hidden="true" />
                                    <button
                                      type="button"
                                      onClick={() => handleRowAction(acc, "reactivate")}
                                      title="Reactivate Account"
                                      className="p-1.5 rounded-lg text-emerald-400 hover:bg-emerald-500/15 cursor-pointer"
                                    >
                                      <RotateCcw className="h-4 w-4" />
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openEditModal(acc)}
                                  title="Edit"
                                  className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAccount(acc.id)}
                                  title="Delete"
                                  className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Card View */}
                <div className="lg:hidden p-3 space-y-3">
                  {group.items.map((acc) => {
                    const ageDays = daysSince(acc.account_created_date);
                    const doneForToday =
                      acc.health_status === "Active" && acc.sent_today >= acc.daily_cap;
                    const isDisabled = acc.health_status === "Disabled";
                    const isCopiedRecently = (copiedEmails[acc.id] || 0) > nowTs;

                    return (
                      <Card
                        key={acc.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/plain", acc.id);
                          setDraggingId(acc.id);
                        }}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDragOverBatchId(null);
                        }}
                        style={{
                          backgroundColor:
                            !doneForToday && !isDisabled
                              ? `${group.color}0c`
                              : undefined,
                        }}
                        className={cn(
                          "p-4 space-y-3 bg-zinc-950/70",
                          doneForToday && "border-emerald-500/40 bg-emerald-950/15",
                          isDisabled && "opacity-65",
                          draggingId === acc.id && "opacity-40"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div
                              className={cn(
                                "inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 max-w-full transition-colors",
                                isCopiedRecently
                                  ? "border-rose-500/60 bg-rose-500/20"
                                  : "border-yellow-400/25 bg-yellow-400/10"
                              )}
                            >
                              <span
                                className={cn(
                                  "text-xs font-semibold font-mono truncate",
                                  isCopiedRecently ? "text-rose-200" : "text-yellow-200"
                                )}
                              >
                                {acc.email_address}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyEmail(acc.id, acc.email_address)}
                                className={cn(
                                  "shrink-0",
                                  isCopiedRecently ? "text-rose-300" : "text-yellow-300"
                                )}
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <p className="mt-1 text-xs text-zinc-400">{acc.name}</p>
                          </div>
                          <Badge
                            variant={
                              acc.health_status === "Active"
                                ? "success"
                                : acc.health_status === "Bounced"
                                ? "warning"
                                : "danger"
                            }
                          >
                            {acc.health_status}
                          </Badge>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <Badge variant={acc.warmup_stage === "Ready" ? "success" : "warning"}>
                            {acc.warmup_stage} · {ageDays}d · Warmed {warmupCounts[acc.id] || 0}x
                          </Badge>
                          {(acc.warmup_stage === "New" || acc.warmup_stage === "Warming") && (
                            <button
                              type="button"
                              onClick={() => handleWarmupTick(acc)}
                              className="inline-flex h-8 items-center rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 text-[11px] font-semibold text-amber-300"
                            >
                              +1 Warm
                            </button>
                          )}
                          {(responseCounts[acc.id] || 0) > 0 && (
                            <Badge variant="success">
                              <CalendarCheck className="h-3 w-3" />
                              {responseCounts[acc.id]} Resp
                            </Badge>
                          )}
                          <button
                            type="button"
                            onClick={() => handleLogResponse(acc)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 text-[11px] font-semibold text-emerald-300"
                          >
                            <CalendarCheck className="h-3 w-3" />
                            Appt
                          </button>
                          {doneForToday && <Badge variant="success">Done for today</Badge>}
                          {acc.bounce_count > 0 && (
                            <Badge variant="danger">{acc.bounce_count} Bounces</Badge>
                          )}
                        </div>

                        {/* Mobile Master Fwd Dropdown & Quick Copy/Edit (>= 44px touch targets) */}
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-800/70">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-zinc-400">Fwd:</span>
                            <select
                              value={acc.master_forwarded ? "yes" : "no"}
                              onChange={(e) =>
                                handleSetMasterForward(acc, e.target.value === "yes")
                              }
                              className={cn(
                                "h-11 rounded-xl border px-3 text-xs font-medium",
                                acc.master_forwarded
                                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                                  : "border-zinc-700 bg-zinc-900 text-zinc-300"
                              )}
                            >
                              <option value="yes" className="bg-zinc-950 text-zinc-100">
                                Yes
                              </option>
                              <option value="no" className="bg-zinc-950 text-zinc-100">
                                No
                              </option>
                            </select>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {acc.has_password && (
                              <button
                                type="button"
                                onClick={() => handleCopySecret(acc.id, "password")}
                                className="inline-flex h-11 px-3 items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 text-xs text-zinc-300"
                              >
                                <Copy className="h-3.5 w-3.5" />
                                PW
                              </button>
                            )}
                            {acc.has_app_password && (
                              <button
                                type="button"
                                onClick={() => handleCopySecret(acc.id, "app_password")}
                                className="inline-flex h-11 px-3 items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 text-xs text-zinc-300"
                              >
                                <Copy className="h-3.5 w-3.5" />
                                APP
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(acc)}
                              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Email Account Modal */}
      <Modal
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        title={editingAccount ? "Edit Email Account" : "Add Email Account"}
        description="Passwords & App Passwords are encrypted server-side before saving."
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveAccount} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label>Sender Name</Label>
              <Input
                required
                placeholder="e.g. Shahriar Hasan"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
              />
            </div>
            <div>
              <Label>Email Address</Label>
              <Input
                required
                type="email"
                placeholder="shahriar@dynamicbpo.co"
                value={formEmail}
                onChange={(e) => setFormEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label>
                Password {editingAccount && "(leave blank to keep current)"}
              </Label>
              <Input
                type="password"
                placeholder="••••••••••••"
                value={formPassword}
                onChange={(e) => setFormPassword(e.target.value)}
              />
            </div>
            <div>
              <Label>
                App Password {editingAccount && "(leave blank to keep current)"}
              </Label>
              <Input
                type="password"
                placeholder="xxxx xxxx xxxx xxxx"
                value={formAppPassword}
                onChange={(e) => setFormAppPassword(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label>Batch (10/group)</Label>
              <Select
                value={formBatchId}
                onChange={(e) => setFormBatchId(e.target.value)}
              >
                <option value="auto">Auto-assign (10 per batch)</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Warm-up Stage</Label>
              <Select
                value={
                  formWarmup === "Ready" && Number(formDailyCap) >= 15
                    ? "Super"
                    : formWarmup
                }
                onChange={(e) => handleWarmupChange(e.target.value)}
              >
                <option value="New">New (2/day)</option>
                <option value="Warming">Warming (5/day)</option>
                <option value="Ready">Ready (10/day)</option>
                <option value="Super">Super (15/day)</option>
                <option value="Quarantine">Quarantine</option>
              </Select>
            </div>
            <div>
              <Label>Health Status</Label>
              <Select
                value={formHealth}
                onChange={(e) => setFormHealth(e.target.value as HealthStatus)}
              >
                <option value="Active">Active</option>
                <option value="Bounced">Bounced</option>
                <option value="Disabled">Disabled</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label>Daily Cap</Label>
              <Input
                type="number"
                min={0}
                value={formDailyCap}
                onChange={(e) => setFormDailyCap(e.target.value)}
              />
            </div>
            <div>
              <Label>Account Created Date</Label>
              <Input
                type="date"
                value={formCreatedDate}
                onChange={(e) => setFormCreatedDate(e.target.value)}
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-xs font-medium text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formMasterForwarded}
                  onChange={(e) => setFormMasterForwarded(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 text-indigo-600"
                />
                Master Email Forwarded
              </label>
            </div>
          </div>

          <div>
            <Label>Notes</Label>
            <Textarea
              rows={2}
              placeholder="Registrar, domain, recovery info..."
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
              <ShieldAlert className="h-3.5 w-3.5 text-indigo-400" />
              AES-256-GCM encrypted at rest
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" onClick={() => setAccountModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : editingAccount ? "Save Changes" : "Add Account"}
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Create Batch Modal */}
      <Modal
        open={batchModalOpen}
        onClose={() => setBatchModalOpen(false)}
        title="Create Email Batch"
        description="Organize your 150+ accounts into color-coded batches of 10."
      >
        <form onSubmit={handleCreateBatch} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Batch Name</Label>
              <Input
                required
                placeholder="Batch 1"
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
              />
            </div>
            <div>
              <Label>Batch Number</Label>
              <Input
                required
                type="number"
                min={1}
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
              />
            </div>
          </div>
          <div>
            <Label>Badge Color</Label>
            <div className="flex flex-wrap gap-2">
              {BATCH_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setBatchColor(c)}
                  className={cn(
                    "h-8 w-8 rounded-full border-2 transition-transform cursor-pointer",
                    batchColor === c ? "border-white scale-110" : "border-transparent"
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setBatchModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Creating..." : "Create Batch"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
