"use client";

import * as React from "react";
import {
  Plus,
  Search,
  Download,
  Upload,
  ExternalLink,
  Copy,
  Pencil,
  Trash2,
  AlertTriangle,
  CalendarClock,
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
  const [modalOpen, setModalOpen] = React.useState(openNewOnMount);
  const [editingLead, setEditingLead] = React.useState<Lead | null>(null);
  const [saving, setSaving] = React.useState(false);

  // Form state
  const [companyName, setCompanyName] = React.useState("");
  const [websiteUrl, setWebsiteUrl] = React.useState("");
  const [emailAddress, setEmailAddress] = React.useState("");
  const [niche, setNiche] = React.useState("General");
  const [status, setStatus] = React.useState<LeadStatus>("Pending");
  const [followUpDate, setFollowUpDate] = React.useState("");
  const [autoFollowUp, setAutoFollowUp] = React.useState(true);
  const [assignedAccountId, setAssignedAccountId] = React.useState("");
  const [notes, setNotes] = React.useState("");

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const accountMap = React.useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  // Live Duplicate Checker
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

  const openAddModal = () => {
    setEditingLead(null);
    setCompanyName("");
    setWebsiteUrl("");
    setEmailAddress("");
    setNiche("General");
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
    setWebsiteUrl(lead.website_url || "");
    setEmailAddress(lead.email_address);
    setNiche(lead.niche);
    setStatus(lead.status);
    setFollowUpDate(lead.follow_up_date || "");
    setAutoFollowUp(true);
    setAssignedAccountId(lead.assigned_email_account_id || "");
    setNotes(lead.notes || "");
    setModalOpen(true);
  };

  const handleStatusFormChange = (nextStatus: LeadStatus) => {
    setStatus(nextStatus);
    if (nextStatus === "Sent" && autoFollowUp && !followUpDate) {
      setFollowUpDate(addDaysISO(3));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (duplicateMatch) {
      toast({
        title: "Duplicate lead email detected",
        description: `${duplicateMatch.email_address} already exists under ${duplicateMatch.company_name}.`,
        type: "error",
      });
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
        company_name: companyName.trim(),
        website_url: websiteUrl.trim() || null,
        email_address: emailAddress.trim().toLowerCase(),
        niche: niche.trim() || "General",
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

  const handleQuickStatusChange = async (lead: Lead, nextStatus: LeadStatus) => {
    const supabase = createClient();
    const nextFollowUp =
      nextStatus === "Sent" && !lead.follow_up_date ? addDaysISO(3) : lead.follow_up_date;

    const { data, error } = await supabase
      .from("leads")
      .update({
        status: nextStatus,
        follow_up_date: nextFollowUp,
      })
      .eq("id", lead.id)
      .select("*")
      .single();

    if (error) {
      toast({ title: "Status update failed", description: error.message, type: "error" });
      return;
    }

    setLeads((prev) => prev.map((l) => (l.id === lead.id ? (data as Lead) : l)));
    if (nextStatus === "Sent" && nextFollowUp) {
      toast({
        title: "Marked Sent",
        description: `Follow-up scheduled for ${formatShortDate(nextFollowUp)}`,
        type: "success",
      });
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this lead?")) return;
    const supabase = createClient();
    const { error } = await supabase.from("leads").delete().eq("id", id);
    if (!error) {
      setLeads((prev) => prev.filter((l) => l.id !== id));
      toast({ title: "Lead deleted", type: "info" });
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "company_name",
      "website_url",
      "email_address",
      "niche",
      "status",
      "follow_up_date",
      "notes",
    ];
    const rows = filteredLeads.map((l) => [
      l.company_name,
      l.website_url || "",
      l.email_address,
      l.niche,
      l.status,
      l.follow_up_date || "",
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
    const existingSet = new Set(leads.map((l) => l.email_address.toLowerCase()));

    const freshRows: Array<Record<string, unknown>> = [];
    let skipped = 0;

    for (const r of parsed) {
      const email = (r.email_address || "").trim().toLowerCase();
      if (!email || existingSet.has(email)) {
        skipped++;
        continue;
      }
      existingSet.add(email);
      freshRows.push({
        company_name: r.company_name || email.split("@")[1] || "Unknown",
        website_url: r.website_url || null,
        email_address: email,
        niche: r.niche || "General",
        status: (["Pending", "Sent", "Replied", "Bounced", "Do Not Contact"].includes(r.status)
          ? r.status
          : "Pending") as LeadStatus,
        follow_up_date: r.follow_up_date || null,
        notes: r.notes || null,
      });
    }

    if (freshRows.length === 0) {
      toast({
        title: "No new leads imported",
        description: `${skipped} duplicates or invalid rows skipped.`,
        type: "warning",
      });
      return;
    }

    const supabase = createClient();
    const { data, error } = await supabase.from("leads").insert(freshRows).select("*");
    if (error) {
      toast({ title: "Import error", description: error.message, type: "error" });
    } else {
      setLeads((prev) => [...((data as Lead[]) || []), ...prev]);
      toast({
        title: `Imported ${data?.length || 0} leads`,
        description: skipped > 0 ? `${skipped} duplicates skipped.` : undefined,
        type: "success",
      });
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const filteredLeads = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (statusFilter !== "all" && l.status !== statusFilter) return false;
      if (q) {
        return (
          l.company_name.toLowerCase().includes(q) ||
          l.email_address.toLowerCase().includes(q) ||
          l.niche.toLowerCase().includes(q) ||
          (l.notes || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [leads, search, statusFilter]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            Lead &amp; Email Collector
          </h1>
          <p className="text-sm text-zinc-400">
            {filteredLeads.length} leads · Built-in duplicate protection &amp; +3d follow-up reminders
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
          <Button size="sm" variant="outline" onClick={() => fileInputRef.current?.click()}>
            <Upload className="h-3.5 w-3.5" />
            Import CSV
          </Button>
          <Button size="sm" variant="outline" onClick={handleExportCsv}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Button size="sm" onClick={openAddModal}>
            <Plus className="h-3.5 w-3.5" />
            Log Lead
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
          <Input
            placeholder="Search company, email, niche, or notes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="sm:w-48"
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
      {filteredLeads.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-sm font-medium text-zinc-300">No leads found</p>
          <p className="mt-1 text-xs text-zinc-500">
            Log scraped target emails manually or import a CSV list.
          </p>
          <Button size="sm" className="mt-4" onClick={openAddModal}>
            <Plus className="h-4 w-4" />
            Log First Lead
          </Button>
        </Card>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block rounded-xl border border-zinc-800/80 bg-zinc-900/50 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-800/80 bg-zinc-950/60 text-zinc-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Company</th>
                  <th className="px-3 py-3 font-medium">Target Email</th>
                  <th className="px-3 py-3 font-medium">Niche</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 font-medium">Follow-up</th>
                  <th className="px-3 py-3 font-medium">Sender Account</th>
                  <th className="px-3 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {filteredLeads.map((lead) => {
                  const sender = lead.assigned_email_account_id
                    ? accountMap.get(lead.assigned_email_account_id)
                    : undefined;
                  return (
                    <tr key={lead.id} className="hover:bg-zinc-900/70 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-medium text-zinc-100">{lead.company_name}</div>
                        {lead.website_url && (
                          <a
                            href={
                              lead.website_url.startsWith("http")
                                ? lead.website_url
                                : `https://${lead.website_url}`
                            }
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-indigo-400 hover:underline mt-0.5"
                          >
                            {lead.website_url}
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-1.5 font-mono text-zinc-200">
                          {lead.email_address}
                          <button
                            type="button"
                            onClick={async () => {
                              await navigator.clipboard.writeText(lead.email_address);
                              toast({ title: "Email copied", type: "success" });
                            }}
                            className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <Badge variant="outline">{lead.niche}</Badge>
                      </td>
                      <td className="px-3 py-3">
                        <select
                          value={lead.status}
                          onChange={(e) =>
                            handleQuickStatusChange(lead, e.target.value as LeadStatus)
                          }
                          className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-xs text-zinc-200 focus:outline-none focus:border-indigo-500"
                        >
                          <option value="Pending">Pending</option>
                          <option value="Sent">Sent</option>
                          <option value="Replied">Replied</option>
                          <option value="Bounced">Bounced</option>
                          <option value="Do Not Contact">Do Not Contact</option>
                        </select>
                      </td>
                      <td className="px-3 py-3 text-zinc-400">
                        {lead.follow_up_date ? (
                          <span className="inline-flex items-center gap-1 text-amber-300">
                            <CalendarClock className="h-3 w-3" />
                            {formatShortDate(lead.follow_up_date)}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-3 py-3 text-zinc-400 font-mono text-[11px]">
                        {sender ? sender.email_address : "Unassigned"}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(lead)}
                            className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(lead.id)}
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
          <div className="md:hidden space-y-3">
            {filteredLeads.map((lead) => (
              <Card key={lead.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-zinc-100 truncate">
                      {lead.company_name}
                    </p>
                    <p className="text-xs font-mono text-zinc-400 truncate">
                      {lead.email_address}
                    </p>
                  </div>
                  <Badge variant={STATUS_BADGE[lead.status]}>{lead.status}</Badge>
                </div>

                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>{lead.niche}</span>
                  {lead.follow_up_date && (
                    <span className="text-amber-300">
                      Follow-up: {formatShortDate(lead.follow_up_date)}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-800/70">
                  <select
                    value={lead.status}
                    onChange={(e) =>
                      handleQuickStatusChange(lead, e.target.value as LeadStatus)
                    }
                    className="h-11 flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-xs text-zinc-200"
                  >
                    <option value="Pending">Pending</option>
                    <option value="Sent">Sent (+3d reminder)</option>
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
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(lead)}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      {/* Add / Edit Lead Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingLead ? "Edit Lead" : "Log New Lead"}
        description="Duplicate emails are automatically checked against your database."
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label>Company Name</Label>
              <Input
                required
                placeholder="Acme Logistics LLC"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
              />
            </div>
            <div>
              <Label>Website URL</Label>
              <Input
                placeholder="https://acmelogistics.com"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
              />
            </div>
          </div>

          <div>
            <Label>Target Email Address</Label>
            <Input
              required
              type="email"
              placeholder="info@acmelogistics.com"
              value={emailAddress}
              onChange={(e) => setEmailAddress(e.target.value)}
            />
            {duplicateMatch && (
              <div className="mt-2 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Duplicate found: already logged for{" "}
                  <strong>{duplicateMatch.company_name}</strong> ({duplicateMatch.status}).
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label>Niche / Category</Label>
              <Input
                placeholder="E-commerce, SaaS, BPO..."
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
              />
            </div>
            <div>
              <Label>Status</Label>
              <Select
                value={status}
                onChange={(e) => handleStatusFormChange(e.target.value as LeadStatus)}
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
              placeholder="Decision maker info, pain points..."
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
    </div>
  );
}
