"use client";

import * as React from "react";
import {
  Plus,
  Search,
  Download,
  Upload,
  Copy,
  Pencil,
  Trash2,
  AlertTriangle,
  FileText,
  ClipboardPaste,
  CalendarDays,
  Check,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { addDaysISO, formatShortDate, getTodayISO, parseCsv, toCsv } from "@/lib/utils";
import type { Lead, LeadStatus } from "@/types/database";

interface AccountOption {
  id: string;
  name: string;
  email_address: string;
}

const STATUS_BADGE: Record<LeadStatus, "default" | "info" | "success" | "warning" | "danger"> = {
  Pending: "default",
  Sent: "info",
  Replied: "success",
  Bounced: "warning",
  "Do Not Contact": "danger",
};

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;

function parsePastedRows(
  rawText: string
): Array<{ email: string; mobile: string; location: string }> {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const results: Array<{ email: string; mobile: string; location: string }> = [];

  for (const line of lines) {
    // Support tab-separated (Google Sheets / Excel) or comma-separated
    const cols = line.includes("\t")
      ? line.split("\t").map((c) => c.trim())
      : line.includes(",")
      ? line.split(",").map((c) => c.trim())
      : [line];

    let email = "";
    const otherCols: string[] = [];

    for (const col of cols) {
      const match = col.match(EMAIL_REGEX);
      if (!email && match) {
        email = match[0].toLowerCase();
      } else if (col) {
        otherCols.push(col);
      }
    }

    if (!email) continue;
    // Skip header row if pasted
    if (email === "email" || email === "email_address") continue;

    const mobile = otherCols[0] || "";
    const location = otherCols[1] || "";
    results.push({ email, mobile, location });
  }

  return results;
}

export function LeadsClient({
  initialLeads,
  accounts,
  initialSearch = "",
  openNewOnMount = false,
}: {
  initialLeads: Lead[];
  accounts: AccountOption[];
  initialSearch?: string;
  openNewOnMount?: boolean;
}) {
  const { toast } = useToast();
  const [leads, setLeads] = React.useState<Lead[]>(initialLeads);
  const [search, setSearch] = React.useState(initialSearch);
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [dateFilter, setDateFilter] = React.useState<string>("all");

  // Quick Inline Spreadsheet Add Row
  const [quickEmail, setQuickEmail] = React.useState("");
  const [quickMobile, setQuickMobile] = React.useState("");
  const [quickLocation, setQuickLocation] = React.useState("");
  const [addingQuick, setAddingQuick] = React.useState(false);

  // Bulk Paste Modal
  const [pasteModalOpen, setPasteModalOpen] = React.useState(false);
  const [pasteText, setPasteText] = React.useState("");
  const [pasting, setPasting] = React.useState(false);

  // Full Edit / Add Modal
  const [modalOpen, setModalOpen] = React.useState(openNewOnMount);
  const [editingLead, setEditingLead] = React.useState<Lead | null>(null);
  const [saving, setSaving] = React.useState(false);

  // Modal Form state
  const [companyName, setCompanyName] = React.useState("");
  const [mobileInput, setMobileInput] = React.useState("");
  const [emailAddress, setEmailAddress] = React.useState("");
  const [locationInput, setLocationInput] = React.useState("");
  const [status, setStatus] = React.useState<LeadStatus>("Pending");
  const [followUpDate, setFollowUpDate] = React.useState("");
  const [autoFollowUp, setAutoFollowUp] = React.useState(true);
  const [assignedAccountId, setAssignedAccountId] = React.useState("");
  const [notes, setNotes] = React.useState("");

  const [copiedDateKey, setCopiedDateKey] = React.useState<string | null>(null);
  const [resetModalOpen, setResetModalOpen] = React.useState(false);
  const [resetConfirmText, setResetConfirmText] = React.useState("");
  const [resetting, setResetting] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const duplicateMatch = React.useMemo(() => {
    const normalized = emailAddress.trim().toLowerCase();
    if (!normalized) return null;
    return (
      leads.find(
        (l) =>
          l.email_address.toLowerCase() === normalized &&
          l.id !== editingLead?.id
      ) || null
    );
  }, [emailAddress, leads, editingLead]);

  const insertBulkParsed = async (
    parsed: Array<{ email: string; mobile: string; location: string }>
  ) => {
    if (parsed.length === 0) {
      toast({ title: "No valid email addresses found", type: "warning" });
      return;
    }

    const existingSet = new Set(leads.map((l) => l.email_address.toLowerCase()));
    const freshRows: Array<Record<string, unknown>> = [];
    let skipped = 0;

    for (const row of parsed) {
      if (existingSet.has(row.email)) {
        skipped++;
        continue;
      }
      existingSet.add(row.email);
      freshRows.push({
        company_name: row.email.split("@")[0] || "Lead",
        website_url: row.mobile || null,
        email_address: row.email,
        niche: row.location || "—",
        status: "Pending" as LeadStatus,
      });
    }

    if (freshRows.length === 0) {
      toast({
        title: "All emails already exist",
        description: `${skipped} duplicate(s) skipped.`,
        type: "warning",
      });
      return;
    }

    const supabase = createClient();
    const { data, error } = await supabase.from("leads").insert(freshRows).select("*");
    if (error) {
      toast({ title: "Failed to save pasted rows", description: error.message, type: "error" });
      return;
    }

    setLeads((prev) => [...((data as Lead[]) || []), ...prev]);
    toast({
      title: `Added ${data?.length || 0} email(s)`,
      description: skipped > 0 ? `${skipped} duplicate(s) skipped.` : undefined,
      type: "success",
    });
  };

  // Direct multi-line paste in the Quick Add Email input
  const handleQuickPaste = async (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text");
    if (text.includes("\n") || text.includes("\t")) {
      e.preventDefault();
      const parsed = parsePastedRows(text);
      if (parsed.length > 0) {
        setAddingQuick(true);
        await insertBulkParsed(parsed);
        setAddingQuick(false);
      }
    }
  };

  const handleQuickAddRow = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = quickEmail.trim().toLowerCase();
    if (!email) return;

    const exists = leads.some((l) => l.email_address.toLowerCase() === email);
    if (exists) {
      toast({
        title: "Duplicate email",
        description: `${email} is already in your sheet.`,
        type: "warning",
      });
      return;
    }

    setAddingQuick(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("leads")
        .insert({
          company_name: email.split("@")[0] || "Lead",
          website_url: quickMobile.trim() || null,
          email_address: email,
          niche: quickLocation.trim() || "—",
          status: "Pending",
        })
        .select("*")
        .single();

      if (error) throw error;
      setLeads((prev) => [data as Lead, ...prev]);
      setQuickEmail("");
      setQuickMobile("");
      setQuickLocation("");
      toast({ title: "Row added", type: "success" });
    } catch (err) {
      toast({
        title: "Could not add row",
        description: err instanceof Error ? err.message : "Error",
        type: "error",
      });
    } finally {
      setAddingQuick(false);
    }
  };

  const handleInlineUpdate = async (
    lead: Lead,
    field: "email_address" | "website_url" | "niche" | "status",
    value: string
  ) => {
    const trimmed = value.trim();
    if (field === "email_address") {
      if (!trimmed || trimmed.toLowerCase() === lead.email_address) return;
      const dup = leads.some(
        (l) => l.id !== lead.id && l.email_address.toLowerCase() === trimmed.toLowerCase()
      );
      if (dup) {
        toast({ title: "Duplicate email exists", type: "warning" });
        return;
      }
    }

    const updates: Record<string, unknown> = {};
    if (field === "email_address") updates.email_address = trimmed.toLowerCase();
    else if (field === "website_url") updates.website_url = trimmed || null;
    else if (field === "niche") updates.niche = trimmed || "—";
    else if (field === "status") {
      updates.status = trimmed as LeadStatus;
      if (trimmed === "Sent" && !lead.follow_up_date) {
        updates.follow_up_date = addDaysISO(3);
      }
    }

    const supabase = createClient();
    const { data, error } = await supabase
      .from("leads")
      .update(updates)
      .eq("id", lead.id)
      .select("*")
      .single();

    if (error) {
      toast({ title: "Update failed", description: error.message, type: "error" });
      return;
    }

    setLeads((prev) => prev.map((l) => (l.id === lead.id ? (data as Lead) : l)));
  };

  const openAddModal = () => {
    setEditingLead(null);
    setCompanyName("");
    setMobileInput("");
    setEmailAddress("");
    setLocationInput("");
    setStatus("Pending");
    setFollowUpDate("");
    setAutoFollowUp(true);
    setAssignedAccountId(accounts[0]?.id || "");
    setNotes("");
    setModalOpen(true);
  };

  const openEditModal = (lead: Lead) => {
    setEditingLead(lead);
    setCompanyName(lead.company_name);
    setMobileInput(lead.website_url || "");
    setEmailAddress(lead.email_address);
    setLocationInput(lead.niche === "—" ? "" : lead.niche);
    setStatus(lead.status);
    setFollowUpDate(lead.follow_up_date || "");
    setAutoFollowUp(true);
    setAssignedAccountId(lead.assigned_email_account_id || "");
    setNotes(lead.notes || "");
    setModalOpen(true);
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (duplicateMatch) {
      toast({ title: "Duplicate email detected", type: "error" });
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const computedFollowUp =
        status === "Sent" && autoFollowUp && !followUpDate
          ? addDaysISO(3)
          : followUpDate || null;

      const payload = {
        company_name: companyName.trim() || emailAddress.trim().split("@")[0] || "Lead",
        website_url: mobileInput.trim() || null,
        email_address: emailAddress.trim().toLowerCase(),
        niche: locationInput.trim() || "—",
        status,
        follow_up_date: computedFollowUp,
        assigned_email_account_id: assignedAccountId || null,
        notes: notes.trim() || null,
      };

      if (editingLead) {
        const { data, error } = await supabase
          .from("leads")
          .update(payload)
          .eq("id", editingLead.id)
          .select("*")
          .single();
        if (error) throw error;
        setLeads((prev) => prev.map((l) => (l.id === editingLead.id ? (data as Lead) : l)));
        toast({ title: "Lead updated", type: "success" });
      } else {
        const { data, error } = await supabase
          .from("leads")
          .insert(payload)
          .select("*")
          .single();
        if (error) throw error;
        setLeads((prev) => [data as Lead, ...prev]);
        toast({ title: "Lead added", type: "success" });
      }
      setModalOpen(false);
    } catch (err) {
      toast({
        title: "Could not save lead",
        description: err instanceof Error ? err.message : "Database error",
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const supabase = createClient();
    const { error } = await supabase.from("leads").delete().eq("id", id);
    if (!error) {
      setLeads((prev) => prev.filter((l) => l.id !== id));
      toast({ title: "Row deleted", type: "info" });
    }
  };

  const handleCopyEmailsList = async (items: Lead[], dateKey: string) => {
    if (items.length === 0) return;
    const text = items.map((l) => l.email_address).join("\n");
    await navigator.clipboard.writeText(text);
    setCopiedDateKey(dateKey);
    toast({
      title: `Copied ${items.length} email(s)`,
      description: dateKey === "all" ? "All filtered emails" : formatShortDate(dateKey),
      type: "success",
    });
    setTimeout(() => setCopiedDateKey(null), 1800);
  };

  const handleDownloadTxt = (items: Lead[], dateKey: string) => {
    if (items.length === 0) return;
    const text = items.map((l) => l.email_address).join("\n");
    const blob = new Blob([text], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download =
      dateKey === "all"
        ? `dynamic-desk-emails-${getTodayISO()}.txt`
        : `dynamic-desk-emails-${dateKey}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: `Downloaded ${items.length} email(s) (.txt)`, type: "success" });
  };

  const handleExportCsv = () => {
    const headers = ["email_address", "mobile", "location", "status", "date", "notes"];
    const rows = filteredLeads.map((l) => [
      l.email_address,
      l.website_url || "",
      l.niche === "—" ? "" : l.niche,
      l.status,
      l.created_at.slice(0, 10),
      l.notes || "",
    ]);
    const csv = toCsv(headers, rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dynamic-desk-leads-${getTodayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseCsv(text);
    const structured = parsed
      .map((r) => ({
        email: (r.email_address || r.email || r.mail || "").trim().toLowerCase(),
        mobile: (r.mobile || r.phone || r.website_url || "").trim(),
        location: (r.location || r.niche || r.city || r.country || "").trim(),
      }))
      .filter((r) => r.email && EMAIL_REGEX.test(r.email));

    // Fallback to raw email-only / headerless CSV parsing
    const finalRows = structured.length > 0 ? structured : parsePastedRows(text);
    await insertBulkParsed(finalRows);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleResetLeads = async () => {
    if (resetConfirmText.trim() !== "RESET") return;
    setResetting(true);
    try {
      const res = await fetch("/api/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "leads", confirmText: "RESET" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Reset failed");
      setLeads([]);
      setResetModalOpen(false);
      setResetConfirmText("");
      toast({ title: "Lead Spreadsheet cleared", type: "success" });
    } catch (err) {
      toast({
        title: "Reset failed",
        description: err instanceof Error ? err.message : "Error",
        type: "error",
      });
    } finally {
      setResetting(false);
    }
  };

  const uniqueDates = React.useMemo(() => {
    const set = new Set<string>();
    for (const l of leads) {
      set.add(l.created_at.slice(0, 10));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [leads]);

  const filteredLeads = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (statusFilter !== "all" && l.status !== statusFilter) return false;
      if (dateFilter !== "all" && l.created_at.slice(0, 10) !== dateFilter) return false;
      if (q) {
        return (
          l.email_address.toLowerCase().includes(q) ||
          (l.website_url || "").toLowerCase().includes(q) ||
          l.niche.toLowerCase().includes(q) ||
          l.company_name.toLowerCase().includes(q) ||
          (l.notes || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [leads, search, statusFilter, dateFilter]);

  const groupedByDate = React.useMemo(() => {
    const map = new Map<string, Lead[]>();
    for (const l of filteredLeads) {
      const d = l.created_at.slice(0, 10);
      const arr = map.get(d) || [];
      arr.push(l);
      map.set(d, arr);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredLeads]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            Lead Email Spreadsheet
          </h1>
          <p className="text-sm text-zinc-400">
            {filteredLeads.length} emails · Paste directly from Sheets/Excel, grouped by date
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
            variant="secondary"
            onClick={() => handleCopyEmailsList(filteredLeads, "all")}
            disabled={filteredLeads.length === 0}
          >
            {copiedDateKey === "all" ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            Copy All ({filteredLeads.length})
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleDownloadTxt(filteredLeads, "all")}
            disabled={filteredLeads.length === 0}
          >
            <FileText className="h-3.5 w-3.5" />
            Download .txt
          </Button>
          <Button size="sm" variant="outline" onClick={() => fileInputRef.current?.click()}>
            <Upload className="h-3.5 w-3.5" />
            CSV
          </Button>
          <Button size="sm" variant="outline" onClick={handleExportCsv}>
            <Download className="h-3.5 w-3.5" />
            Export
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setPasteModalOpen(true)}>
            <ClipboardPaste className="h-3.5 w-3.5" />
            Bulk Paste
          </Button>
          <Button size="sm" onClick={openAddModal}>
            <Plus className="h-3.5 w-3.5" />
            Detailed Add
          </Button>
          {leads.length > 0 && (
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                setResetConfirmText("");
                setResetModalOpen(true);
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Reset
            </Button>
          )}
        </div>
      </div>

      {/* Inline Spreadsheet Quick-Add / Direct Paste Row */}
      <Card className="p-3 border-yellow-400/25 bg-zinc-900/70">
        <form
          onSubmit={handleQuickAddRow}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
        >
          <div className="sm:col-span-5">
            <Input
              placeholder="Paste or type Email(s) here (supports Ctrl+V multi-row from Excel/Sheets)"
              value={quickEmail}
              onChange={(e) => setQuickEmail(e.target.value)}
              onPaste={handleQuickPaste}
              required
              className="h-9 text-xs font-mono"
            />
          </div>
          <div className="sm:col-span-3">
            <Input
              placeholder="Mobile (optional)"
              value={quickMobile}
              onChange={(e) => setQuickMobile(e.target.value)}
              className="h-9 text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <Input
              placeholder="Location (optional)"
              value={quickLocation}
              onChange={(e) => setQuickLocation(e.target.value)}
              className="h-9 text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" size="sm" disabled={addingQuick} className="w-full h-9">
              <Plus className="h-3.5 w-3.5" />
              {addingQuick ? "Adding..." : "Add Row"}
            </Button>
          </div>
        </form>
      </Card>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
          <Input
            placeholder="Search email, mobile, location..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="sm:w-44"
        >
          <option value="all">All Dates</option>
          {uniqueDates.map((d) => (
            <option key={d} value={d}>
              {formatShortDate(d)}
            </option>
          ))}
        </Select>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="sm:w-44"
        >
          <option value="all">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="Sent">Sent</option>
          <option value="Replied">Replied</option>
          <option value="Bounced">Bounced</option>
          <option value="Do Not Contact">Do Not Contact</option>
        </Select>
      </div>

      {/* Empty State */}
      {groupedByDate.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-sm font-medium text-zinc-300">No leads yet</p>
          <p className="mt-1 text-xs text-zinc-500">
            Copy emails from any spreadsheet and paste them into the bar above or click Bulk Paste.
          </p>
        </Card>
      ) : (
        <div className="space-y-5">
          {groupedByDate.map(([dateKey, dateLeads]) => (
            <div
              key={dateKey}
              className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 overflow-hidden"
            >
              {/* Date Group Header with 1-Click Copy & Download .txt */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-b border-zinc-800/80 bg-zinc-950/60">
                <div className="flex items-center gap-2.5">
                  <CalendarDays className="h-4 w-4 text-yellow-400" />
                  <span className="text-sm font-semibold text-zinc-100">
                    {formatShortDate(dateKey)}
                  </span>
                  <Badge variant="purple">{dateLeads.length} emails</Badge>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleCopyEmailsList(dateLeads, dateKey)}
                  >
                    {copiedDateKey === dateKey ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    Copy Date Emails
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleDownloadTxt(dateLeads, dateKey)}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Download .txt
                  </Button>
                </div>
              </div>

              {/* Desktop Spreadsheet Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="border-b border-zinc-800/80 bg-zinc-950/40 text-zinc-400">
                    <tr>
                      <th className="w-[5%] px-3 py-2 font-medium">#</th>
                      <th className="w-[32%] px-3 py-2 font-medium">Email</th>
                      <th className="w-[20%] px-3 py-2 font-medium">Mobile</th>
                      <th className="w-[18%] px-3 py-2 font-medium">Location</th>
                      <th className="w-[14%] px-3 py-2 font-medium">Status</th>
                      <th className="w-[11%] px-3 py-2 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60">
                    {dateLeads.map((lead, idx) => (
                      <tr key={lead.id} className="hover:bg-zinc-900/70 transition-colors">
                        <td className="px-3 py-2 text-zinc-500 font-mono">{idx + 1}</td>
                        <td className="px-3 py-2">
                          <input
                            defaultValue={lead.email_address}
                            onBlur={(e) =>
                              handleInlineUpdate(lead, "email_address", e.target.value)
                            }
                            className="w-full bg-transparent font-mono text-xs text-yellow-200 focus:bg-zinc-950 focus:outline-none focus:ring-1 focus:ring-yellow-400/50 rounded px-1.5 py-1"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            defaultValue={lead.website_url || ""}
                            placeholder="—"
                            onBlur={(e) =>
                              handleInlineUpdate(lead, "website_url", e.target.value)
                            }
                            className="w-full bg-transparent text-xs text-zinc-300 placeholder:text-zinc-600 focus:bg-zinc-950 focus:outline-none focus:ring-1 focus:ring-yellow-400/50 rounded px-1.5 py-1"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            defaultValue={lead.niche === "—" ? "" : lead.niche}
                            placeholder="—"
                            onBlur={(e) => handleInlineUpdate(lead, "niche", e.target.value)}
                            className="w-full bg-transparent text-xs text-zinc-300 placeholder:text-zinc-600 focus:bg-zinc-950 focus:outline-none focus:ring-1 focus:ring-yellow-400/50 rounded px-1.5 py-1"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <select
                            value={lead.status}
                            onChange={(e) =>
                              handleInlineUpdate(lead, "status", e.target.value)
                            }
                            className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-xs text-zinc-200 focus:outline-none focus:border-yellow-400"
                          >
                            <option value="Pending">Pending</option>
                            <option value="Sent">Sent</option>
                            <option value="Replied">Replied</option>
                            <option value="Bounced">Bounced</option>
                            <option value="Do Not Contact">Do Not Contact</option>
                          </select>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await navigator.clipboard.writeText(lead.email_address);
                                toast({ title: "Email copied", type: "success" });
                              }}
                              title="Copy email"
                              className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(lead)}
                              title="Details"
                              className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(lead.id)}
                              title="Delete"
                              className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card View */}
              <div className="md:hidden p-3 space-y-2.5">
                {dateLeads.map((lead) => (
                  <Card key={lead.id} className="p-3.5 space-y-2 bg-zinc-950/70">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-mono font-semibold text-yellow-200 truncate">
                          {lead.email_address}
                        </p>
                        <p className="text-[11px] text-zinc-400 mt-0.5">
                          {lead.website_url || "No mobile"} ·{" "}
                          {lead.niche === "—" ? "No location" : lead.niche}
                        </p>
                      </div>
                      <Badge variant={STATUS_BADGE[lead.status]}>{lead.status}</Badge>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-800/70">
                      <select
                        value={lead.status}
                        onChange={(e) => handleInlineUpdate(lead, "status", e.target.value)}
                        className="h-10 flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 text-xs text-zinc-200"
                      >
                        <option value="Pending">Pending</option>
                        <option value="Sent">Sent</option>
                        <option value="Replied">Replied</option>
                        <option value="Bounced">Bounced</option>
                        <option value="Do Not Contact">Do Not Contact</option>
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(lead.email_address);
                          toast({ title: "Email copied", type: "success" });
                        }}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-300"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(lead.id)}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Bulk Paste Modal */}
      <Modal
        open={pasteModalOpen}
        onClose={() => setPasteModalOpen(false)}
        title="Bulk Paste Leads from Sheet"
        description="Paste rows copied from Google Sheets / Excel (Email, Mobile, Location) or a plain list of emails."
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4">
          <Textarea
            rows={8}
            placeholder={`info@company1.com\t+1 555-0101\tUSA\nhello@company2.com\t+44 7700 900077\tUK\ncontact@company3.com`}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            className="font-mono text-xs"
          />
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400">
              {parsePastedRows(pasteText).length} valid row(s) detected
            </span>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setPasteModalOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={pasting || parsePastedRows(pasteText).length === 0}
                onClick={async () => {
                  setPasting(true);
                  await insertBulkParsed(parsePastedRows(pasteText));
                  setPasting(false);
                  setPasteText("");
                  setPasteModalOpen(false);
                }}
              >
                {pasting ? "Importing..." : "Add Pasted Rows"}
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      {/* Detailed Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingLead ? "Edit Lead Details" : "Add Lead"}
        description="Duplicate emails are automatically checked."
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveModal} className="space-y-4">
          <div>
            <Label>Email Address</Label>
            <Input
              required
              type="email"
              placeholder="info@company.com"
              value={emailAddress}
              onChange={(e) => setEmailAddress(e.target.value)}
            />
            {duplicateMatch && (
              <div className="mt-2 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Duplicate: already logged ({duplicateMatch.status}).</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label>Mobile (optional)</Label>
              <Input
                placeholder="+1 555-0192"
                value={mobileInput}
                onChange={(e) => setMobileInput(e.target.value)}
              />
            </div>
            <div>
              <Label>Location (optional)</Label>
              <Input
                placeholder="USA, UK, Dhaka..."
                value={locationInput}
                onChange={(e) => setLocationInput(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label>Name / Company</Label>
              <Input
                placeholder="Optional"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
              />
            </div>
            <div>
              <Label>Status</Label>
              <Select
                value={status}
                onChange={(e) => {
                  const next = e.target.value as LeadStatus;
                  setStatus(next);
                  if (next === "Sent" && autoFollowUp && !followUpDate) {
                    setFollowUpDate(addDaysISO(3));
                  }
                }}
              >
                <option value="Pending">Pending</option>
                <option value="Sent">Sent</option>
                <option value="Replied">Replied</option>
                <option value="Bounced">Bounced</option>
                <option value="Do Not Contact">Do Not Contact</option>
              </Select>
            </div>
            <div>
              <Label>Follow-up Date</Label>
              <Input
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div>
              <Label>Assigned Email Account</Label>
              <Select
                value={assignedAccountId}
                onChange={(e) => setAssignedAccountId(e.target.value)}
              >
                <option value="">Unassigned</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.email_address})
                  </option>
                ))}
              </Select>
            </div>
            <label className="flex items-center gap-2 pb-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={autoFollowUp}
                onChange={(e) => setAutoFollowUp(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-700 bg-zinc-900"
              />
              Auto-set +3 days follow-up when Sent
            </label>
          </div>

          <div>
            <Label>Notes</Label>
            <Textarea
              rows={2}
              placeholder="Extra details..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || Boolean(duplicateMatch)}>
              {saving ? "Saving..." : editingLead ? "Save Changes" : "Save Lead"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reset All Leads Modal */}
      <Modal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Reset Lead Email Spreadsheet"
        description="This will permanently delete all leads in your spreadsheet."
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/20 p-3 text-xs text-rose-200">
            All <strong>{leads.length}</strong> lead emails will be deleted. Email Vault accounts,
            Templates, and Notes will not be affected.
          </div>
          <div>
            <Label className="text-rose-300">Type RESET to confirm</Label>
            <Input
              placeholder="RESET"
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
              className="border-rose-500/40"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setResetModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={resetConfirmText.trim() !== "RESET" || resetting}
              onClick={handleResetLeads}
            >
              {resetting ? "Resetting..." : "Confirm Reset"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
