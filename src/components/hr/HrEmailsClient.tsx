"use client";

import * as React from "react";
import {
  Upload,
  Search,
  Copy,
  Check,
  Trash2,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn, formatShortDate, getTodayISO } from "@/lib/utils";

interface HrEmailItem {
  id: string;
  email: string;
  markedDate: string; // YYYY-MM-DD or ""
}

const STORAGE_ITEMS_KEY = "dynamic_desk_hr_emails_v1";
const STORAGE_COPIED_KEY = "dynamic_desk_hr_copied_12h_v1";
const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;
const PAGE_SIZE = 100;
const EMAIL_GLOBAL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

export function HrEmailsClient() {
  const { toast } = useToast();
  const [items, setItems] = React.useState<HrEmailItem[]>([]);
  const [copiedMap, setCopiedMap] = React.useState<Record<string, number>>({});
  const [nowTs, setNowTs] = React.useState<number>(() => Date.now());
  const [search, setSearch] = React.useState("");
  const [filterMode, setFilterMode] = React.useState<"all" | "uncopied" | "copied" | "marked">(
    "all"
  );
  const [page, setPage] = React.useState(1);
  const [hydrated, setHydrated] = React.useState(false);

  // Reset modal
  const [resetOpen, setResetOpen] = React.useState(false);
  const [resetText, setResetText] = React.useState("");

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Load saved HR emails and 12h copy highlights
  React.useEffect(() => {
    try {
      const rawItems = localStorage.getItem(STORAGE_ITEMS_KEY);
      if (rawItems) {
        setItems(JSON.parse(rawItems) as HrEmailItem[]);
      }
      const rawCopied = localStorage.getItem(STORAGE_COPIED_KEY);
      if (rawCopied) {
        const parsed = JSON.parse(rawCopied) as Record<string, number>;
        const now = Date.now();
        const active: Record<string, number> = {};
        for (const [k, exp] of Object.entries(parsed)) {
          if (exp > now) active[k] = exp;
        }
        setCopiedMap(active);
      }
    } catch {
      // Ignore storage errors
    }
    setHydrated(true);

    const timer = setInterval(() => {
      const now = Date.now();
      setNowTs(now);
      setCopiedMap((prev) => {
        const next: Record<string, number> = {};
        let changed = false;
        for (const [k, exp] of Object.entries(prev)) {
          if (exp > now) next[k] = exp;
          else changed = true;
        }
        if (changed) {
          try {
            localStorage.setItem(STORAGE_COPIED_KEY, JSON.stringify(next));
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

  const persistItems = (next: HrEmailItem[]) => {
    setItems(next);
    try {
      localStorage.setItem(STORAGE_ITEMS_KEY, JSON.stringify(next));
    } catch {
      toast({
        title: "Storage limit reached",
        description: "Try clearing old HR lists before importing more.",
        type: "error",
      });
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const matches = text.match(EMAIL_GLOBAL_REGEX) || [];

    const existingSet = new Set(items.map((i) => i.email));
    const fresh: HrEmailItem[] = [];
    let duplicates = 0;

    for (const raw of matches) {
      const email = raw.toLowerCase();
      if (existingSet.has(email)) {
        duplicates++;
        continue;
      }
      existingSet.add(email);
      fresh.push({
        id: `${email}-${Math.random().toString(36).slice(2, 8)}`,
        email,
        markedDate: "",
      });
    }

    if (fresh.length === 0) {
      toast({
        title: "No new emails found",
        description: duplicates > 0 ? `${duplicates} duplicate(s) skipped.` : undefined,
        type: "warning",
      });
    } else {
      persistItems([...items, ...fresh]);
      toast({
        title: `Imported ${fresh.length.toLocaleString()} emails`,
        description: duplicates > 0 ? `${duplicates} duplicate(s) skipped.` : undefined,
        type: "success",
      });
    }

    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleCopyEmail = async (item: HrEmailItem) => {
    await navigator.clipboard.writeText(item.email);
    const expiresAt = Date.now() + TWELVE_HOURS_MS;
    setNowTs(Date.now());
    setCopiedMap((prev) => {
      const next = { ...prev, [item.email]: expiresAt };
      try {
        localStorage.setItem(STORAGE_COPIED_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
    toast({ title: "Copied (marked red for 12h)", description: item.email, type: "success" });
  };

  const handleSetMarkedDate = (id: string, dateVal: string) => {
    const next = items.map((item) =>
      item.id === id ? { ...item, markedDate: dateVal } : item
    );
    persistItems(next);
    if (dateVal) {
      toast({
        title: `Checkpoint saved (${formatShortDate(dateVal)})`,
        type: "success",
      });
    }
  };

  const handleResetAll = () => {
    if (resetText.trim() !== "RESET") return;
    setItems([]);
    setCopiedMap({});
    setPage(1);
    try {
      localStorage.removeItem(STORAGE_ITEMS_KEY);
      localStorage.removeItem(STORAGE_COPIED_KEY);
    } catch {
      // Ignore
    }
    setResetOpen(false);
    setResetText("");
    toast({ title: "HR Email list cleared", type: "info" });
  };

  const copiedCount = React.useMemo(
    () => items.filter((i) => (copiedMap[i.email] || 0) > nowTs).length,
    [items, copiedMap, nowTs]
  );

  const lastCheckpoint = React.useMemo(() => {
    let foundIdx = -1;
    let foundItem: HrEmailItem | null = null;
    items.forEach((it, idx) => {
      if (it.markedDate) {
        foundIdx = idx;
        foundItem = it;
      }
    });
    return foundItem ? { index: foundIdx, item: foundItem as HrEmailItem } : null;
  }, [items]);

  const itemIndexMap = React.useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((it, idx) => map.set(it.id, idx));
    return map;
  }, [items]);

  const filteredItems = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const isCopied = (copiedMap[item.email] || 0) > nowTs;
      if (filterMode === "copied" && !isCopied) return false;
      if (filterMode === "uncopied" && isCopied) return false;
      if (filterMode === "marked" && !item.markedDate) return false;
      if (q && !item.email.includes(q) && !item.markedDate.includes(q)) return false;
      return true;
    });
  }, [items, search, filterMode, copiedMap, nowTs]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = React.useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredItems.slice(start, start + PAGE_SIZE);
  }, [filteredItems, safePage]);

  const handleJumpToCheckpoint = () => {
    if (!lastCheckpoint) return;
    setSearch("");
    setFilterMode("all");
    const targetPage = Math.floor(lastCheckpoint.index / PAGE_SIZE) + 1;
    setPage(targetPage);
    toast({
      title: `Jumped to #${lastCheckpoint.index + 1}`,
      description: `${lastCheckpoint.item.email} (${formatShortDate(
        lastCheckpoint.item.markedDate
      )})`,
      type: "info",
    });
  };

  if (!hydrated) return null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            HR Email Queue
          </h1>
          <p className="text-sm text-zinc-400">
            {items.length.toLocaleString()} total emails · {copiedCount.toLocaleString()} copied
            (12h highlight)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.csv"
            onChange={handleFileImport}
            className="hidden"
          />
          {lastCheckpoint && (
            <Button size="sm" variant="secondary" onClick={handleJumpToCheckpoint}>
              <Bookmark className="h-3.5 w-3.5 text-yellow-400" />
              Jump to #{lastCheckpoint.index + 1} ({formatShortDate(lastCheckpoint.item.markedDate)})
            </Button>
          )}
          <Button size="sm" onClick={() => fileInputRef.current?.click()}>
            <Upload className="h-3.5 w-3.5" />
            Import .TXT / .CSV
          </Button>
          {items.length > 0 && (
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                setResetText("");
                setResetOpen(true);
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Reset
            </Button>
          )}
        </div>
      </div>

      {/* Filters & Pagination Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
          <Input
            placeholder="Search among thousands of HR emails..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
        <Select
          value={filterMode}
          onChange={(e) => {
            setFilterMode(e.target.value as typeof filterMode);
            setPage(1);
          }}
          className="sm:w-48"
        >
          <option value="all">All ({items.length})</option>
          <option value="uncopied">Uncopied Only</option>
          <option value="copied">Copied (12h Red)</option>
          <option value="marked">With Date Checkpoint</option>
        </Select>
      </div>

      {/* Empty State */}
      {items.length === 0 ? (
        <Card className="p-10 text-center space-y-3">
          <p className="text-sm font-medium text-zinc-200">No HR emails imported yet</p>
          <p className="text-xs text-zinc-500 max-w-md mx-auto">
            Upload a <code className="text-yellow-300">.txt</code> or{" "}
            <code className="text-yellow-300">.csv</code> file from HR containing thousands of
            emails. Copied emails stay highlighted in red for 12 hours, and you can mark your
            progress date beside any email.
          </p>
          <Button size="sm" onClick={() => fileInputRef.current?.click()}>
            <Upload className="h-4 w-4" />
            Import .TXT / .CSV
          </Button>
        </Card>
      ) : (
        <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 overflow-hidden">
          {/* Pagination Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-zinc-800/80 bg-zinc-950/60 text-xs">
            <div className="flex items-center gap-2 text-zinc-400">
              <span>
                Showing{" "}
                <strong className="text-zinc-100">
                  {(safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, filteredItems.length)}
                </strong>{" "}
                of <strong className="text-zinc-100">{filteredItems.length}</strong>
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
                Prev
              </Button>
              <span className="px-2 font-mono text-zinc-300">
                {safePage} / {totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Email Rows */}
          <div className="divide-y divide-zinc-800/60">
            {pageItems.map((item, idx) => {
              const originalIndex = itemIndexMap.get(item.id) ?? -1;
              const globalNum =
                originalIndex >= 0 ? originalIndex + 1 : (safePage - 1) * PAGE_SIZE + idx + 1;
              const isCopied12h = (copiedMap[item.email] || 0) > nowTs;
              const hasCheckpoint = Boolean(item.markedDate);
              const isCoveredByCheckpoint =
                lastCheckpoint !== null &&
                originalIndex >= 0 &&
                originalIndex <= lastCheckpoint.index;

              return (
                <div
                  key={item.id}
                  className={cn(
                    "flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-zinc-900/70",
                    isCoveredByCheckpoint &&
                      !hasCheckpoint &&
                      "bg-rose-950/25 border-l-2 border-l-rose-500/50",
                    hasCheckpoint && "bg-rose-950/35 border-l-4 border-l-rose-500"
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-11 shrink-0 font-mono text-xs text-zinc-500">
                      #{globalNum}
                    </span>

                    {/* Uniform Aligned Email Box */}
                    <div
                      className={cn(
                        "flex w-68 max-w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 transition-colors min-w-0",
                        isCopied12h
                          ? "border-rose-500/60 bg-rose-500/20"
                          : "border-yellow-400/25 bg-yellow-400/10"
                      )}
                    >
                      <span
                        className={cn(
                          "font-mono text-[13px] font-semibold truncate select-text",
                          isCopied12h ? "text-rose-200" : "text-yellow-200"
                        )}
                      >
                        {item.email}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyEmail(item)}
                        title="Copy email (marks red for 12h)"
                        className={cn(
                          "shrink-0 cursor-pointer",
                          isCopied12h
                            ? "text-rose-300 hover:text-white"
                            : "text-yellow-300/70 hover:text-white"
                        )}
                      >
                        {isCopied12h ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>

                    {isCopied12h && (
                      <Badge variant="danger" className="hidden md:inline-flex">
                        Copied (12h)
                      </Badge>
                    )}
                  </div>

                  {/* Date Checkpoint Field beside Email */}
                  <div className="flex items-center gap-2 pl-14 sm:pl-0 shrink-0">
                    <span className="text-[11px] text-zinc-500 hidden lg:inline">
                      Copied up to:
                    </span>
                    <input
                      type="date"
                      value={item.markedDate}
                      onChange={(e) => handleSetMarkedDate(item.id, e.target.value)}
                      className={cn(
                        "h-8 rounded-lg border px-2 text-xs focus:outline-none focus:border-yellow-400",
                        hasCheckpoint
                          ? "border-yellow-400/50 bg-yellow-400/15 text-yellow-200"
                          : "border-zinc-800 bg-zinc-950 text-zinc-400"
                      )}
                    />
                    <button
                      type="button"
                      onClick={() => handleSetMarkedDate(item.id, getTodayISO())}
                      title="Mark today's date here"
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2 text-[11px] text-zinc-300 hover:border-yellow-400/40 hover:text-yellow-300 cursor-pointer"
                    >
                      <CalendarCheck2 className="h-3.5 w-3.5" />
                      Today
                    </button>
                    {hasCheckpoint && (
                      <button
                        type="button"
                        onClick={() => handleSetMarkedDate(item.id, "")}
                        title="Clear date mark"
                        className="p-1.5 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Reset Modal */}
      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset HR Email Queue"
        description="This will clear all imported HR emails and 12h copy markers."
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/20 p-3 text-xs text-rose-200">
            All <strong>{items.length.toLocaleString()}</strong> HR emails in this queue will be
            removed.
          </div>
          <div>
            <label className="block text-xs font-medium text-rose-300 mb-1.5">
              Type RESET to confirm
            </label>
            <Input
              placeholder="RESET"
              value={resetText}
              onChange={(e) => setResetText(e.target.value)}
              className="border-rose-500/40"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setResetOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={resetText.trim() !== "RESET"}
              onClick={handleResetAll}
            >
              Confirm Reset
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
