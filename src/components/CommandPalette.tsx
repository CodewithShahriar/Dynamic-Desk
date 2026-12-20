"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Mail,
  Users,
  FileText,
  StickyNote,
  X,
  ArrowRight,
  Loader2,
} from "lucide-react";

interface SearchResults {
  emails: Array<{
    id: string;
    name: string;
    email_address: string;
    warmup_stage: string;
    health_status: string;
  }>;
  leads: Array<{
    id: string;
    company_name: string;
    email_address: string;
    status: string;
    niche: string;
  }>;
  templates: Array<{
    id: string;
    title: string;
    category: string;
    subject: string;
  }>;
  notes: Array<{
    id: string;
    title: string;
    category: string;
    is_pinned: boolean;
  }>;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [results, setResults] = React.useState<SearchResults>({
    emails: [],
    leads: [],
    templates: [],
    notes: [],
  });
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 30);
    } else {
      setQuery("");
    }
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults({ emails: [], leads: [], templates: [], notes: [] });
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
        if (res.ok) {
          const data = (await res.json()) as SearchResults;
          setResults(data);
        }
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [query, open]);

  if (!open) return null;

  const navigate = (href: string) => {
    onClose();
    router.push(href);
  };

  const hasResults =
    results.emails.length > 0 ||
    results.leads.length > 0 ||
    results.templates.length > 0 ||
    results.notes.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 backdrop-blur-sm pt-16 sm:pt-24 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-zinc-800/80 px-4 py-3">
          <Search className="h-4 w-4 text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search emails, leads, templates, or notes..."
            className="flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
          />
          {loading && <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />}
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {!query.trim() ? (
            <div className="p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-zinc-500 mb-2">
                Quick Jump
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {[
                  { label: "Email Vault", href: "/emails", icon: Mail },
                  { label: "Lead Collector", href: "/leads", icon: Users },
                  { label: "Template Vault", href: "/templates", icon: FileText },
                  { label: "Notes Workspace", href: "/notes", icon: StickyNote },
                ].map((item) => (
                  <button
                    key={item.href}
                    type="button"
                    onClick={() => navigate(item.href)}
                    className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm text-zinc-300 hover:bg-zinc-900 hover:text-zinc-100 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <item.icon className="h-4 w-4 text-yellow-400" />
                      {item.label}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-zinc-600" />
                  </button>
                ))}
              </div>
            </div>
          ) : !loading && !hasResults ? (
            <div className="py-10 text-center text-sm text-zinc-500">
              No matching records found for &ldquo;{query}&rdquo;
            </div>
          ) : (
            <div className="space-y-3 p-2">
              {results.emails.length > 0 && (
                <div>
                  <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Email Accounts
                  </p>
                  {results.emails.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(`/emails?q=${encodeURIComponent(item.email_address)}`)}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-zinc-900 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Mail className="h-4 w-4 text-indigo-400 shrink-0" />
                        <div className="truncate">
                          <span className="font-medium text-zinc-100">{item.name}</span>
                          <span className="ml-2 text-xs text-zinc-400">{item.email_address}</span>
                        </div>
                      </div>
                      <span className="text-xs text-zinc-500 shrink-0">{item.health_status}</span>
                    </button>
                  ))}
                </div>
              )}

              {results.leads.length > 0 && (
                <div>
                  <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Leads
                  </p>
                  {results.leads.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(`/leads?q=${encodeURIComponent(item.email_address)}`)}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-zinc-900 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Users className="h-4 w-4 text-emerald-400 shrink-0" />
                        <div className="truncate">
                          <span className="font-medium text-zinc-100">{item.company_name}</span>
                          <span className="ml-2 text-xs text-zinc-400">{item.email_address}</span>
                        </div>
                      </div>
                      <span className="text-xs text-zinc-500 shrink-0">{item.status}</span>
                    </button>
                  ))}
                </div>
              )}

              {results.templates.length > 0 && (
                <div>
                  <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Templates
                  </p>
                  {results.templates.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(`/templates?q=${encodeURIComponent(item.title)}`)}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-zinc-900 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="h-4 w-4 text-amber-400 shrink-0" />
                        <div className="truncate">
                          <span className="font-medium text-zinc-100">{item.title}</span>
                          <span className="ml-2 text-xs text-zinc-400">{item.subject}</span>
                        </div>
                      </div>
                      <span className="text-xs text-zinc-500 shrink-0">{item.category}</span>
                    </button>
                  ))}
                </div>
              )}

              {results.notes.length > 0 && (
                <div>
                  <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Notes
                  </p>
                  {results.notes.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(`/notes?id=${item.id}`)}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-zinc-900 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <StickyNote className="h-4 w-4 text-sky-400 shrink-0" />
                        <span className="font-medium text-zinc-100 truncate">{item.title}</span>
                      </div>
                      <span className="text-xs text-zinc-500 shrink-0">{item.category}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
