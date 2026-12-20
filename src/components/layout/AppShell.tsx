"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Mail,
  Users,
  FileText,
  CalendarDays,
  StickyNote,
  Search,
  LogOut,
  Layers,
  Settings,
  Menu,
  X,
  Upload,
  RotateCcw,
  AlertTriangle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { CommandPalette } from "@/components/CommandPalette";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard, color: "text-yellow-400" },
  { href: "/emails", label: "Email Vault", icon: Mail, color: "text-amber-400" },
  { href: "/leads", label: "Leads", icon: Users, color: "text-emerald-400" },
  { href: "/templates", label: "Templates", icon: FileText, color: "text-sky-400" },
  { href: "/social", label: "Social", icon: CalendarDays, color: "text-pink-400" },
  { href: "/notes", label: "Notes", icon: StickyNote, color: "text-violet-400" },
];

interface BrandingSettings {
  title: string;
  subtitle: string;
  iconUrl: string;
}

const DEFAULT_BRANDING: BrandingSettings = {
  title: "Dynamic Desk",
  subtitle: "Cold Email & Social Ops",
  iconUrl: "",
};

const STORAGE_KEY = "dynamic_desk_branding";

export function AppShell({
  children,
  userEmail,
}: {
  children: React.ReactNode;
  userEmail?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { toast } = useToast();
  const [cmdOpen, setCmdOpen] = React.useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [settingsOpen, setSettingsOpen] = React.useState(false);

  const [branding, setBranding] = React.useState<BrandingSettings>(DEFAULT_BRANDING);
  const [draftTitle, setDraftTitle] = React.useState(DEFAULT_BRANDING.title);
  const [draftSubtitle, setDraftSubtitle] = React.useState(DEFAULT_BRANDING.subtitle);
  const [draftIconUrl, setDraftIconUrl] = React.useState(DEFAULT_BRANDING.iconUrl);
  const iconFileRef = React.useRef<HTMLInputElement>(null);

  const [resetScope, setResetScope] = React.useState<"emails" | "all" | null>(null);
  const [resetConfirmText, setResetConfirmText] = React.useState("");
  const [resetting, setResetting] = React.useState(false);

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<BrandingSettings>;
        const loaded: BrandingSettings = {
          title: parsed.title || DEFAULT_BRANDING.title,
          subtitle: parsed.subtitle || DEFAULT_BRANDING.subtitle,
          iconUrl: parsed.iconUrl || "",
        };
        setBranding(loaded);
        setDraftTitle(loaded.title);
        setDraftSubtitle(loaded.subtitle);
        setDraftIconUrl(loaded.iconUrl);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  React.useEffect(() => {
    if (branding.title) {
      document.title = `${branding.title} | ${branding.subtitle || "Workspace"}`;
    }
    if (branding.iconUrl) {
      let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
      if (!link) {
        link = document.createElement("link");
        link.rel = "icon";
        document.head.appendChild(link);
      }
      link.href = branding.iconUrl;
    }
  }, [branding]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  const handleIconUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setDraftIconUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveBranding = (e: React.FormEvent) => {
    e.preventDefault();
    const next: BrandingSettings = {
      title: draftTitle.trim() || DEFAULT_BRANDING.title,
      subtitle: draftSubtitle.trim() || DEFAULT_BRANDING.subtitle,
      iconUrl: draftIconUrl.trim(),
    };
    setBranding(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
    setSettingsOpen(false);
    toast({ title: "Workspace branding updated", type: "success" });
  };

  const handleResetBranding = () => {
    setBranding(DEFAULT_BRANDING);
    setDraftTitle(DEFAULT_BRANDING.title);
    setDraftSubtitle(DEFAULT_BRANDING.subtitle);
    setDraftIconUrl("");
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    setSettingsOpen(false);
    toast({ title: "Restored default icon & title", type: "info" });
  };

  const handleExecuteReset = async () => {
    if (!resetScope || resetConfirmText.trim() !== "RESET") return;
    setResetting(true);
    try {
      const res = await fetch("/api/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: resetScope, confirmText: resetConfirmText.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Reset failed");
      }
      toast({
        title:
          resetScope === "emails"
            ? "Email Vault & Batches cleared"
            : "Factory Reset completed",
        description: "All selected workspace data has been removed.",
        type: "success",
      });
      setResetScope(null);
      setResetConfirmText("");
      setSettingsOpen(false);
      window.location.reload();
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

  const renderBrandIcon = (sizeClass = "h-9 w-9", iconClass = "h-5 w-5") => {
    if (branding.iconUrl) {
      return (
        <img
          src={branding.iconUrl}
          alt={branding.title}
          className={cn(sizeClass, "rounded-xl object-cover shrink-0")}
        />
      );
    }
    return (
      <div
        className={cn(
          sizeClass,
          "flex items-center justify-center rounded-xl bg-yellow-400/15 border border-yellow-400/30 text-yellow-400 shrink-0"
        )}
      >
        <Layers className={iconClass} />
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-72 md:flex-col md:fixed md:inset-y-0 md:left-0 border-r border-zinc-800/90 bg-gradient-to-b from-zinc-950 via-zinc-950 to-zinc-900/95 z-30 shadow-xl shadow-black/40">
        <div className="flex h-16 items-center gap-3.5 px-5 border-b border-zinc-800/80 bg-gradient-to-r from-yellow-400/10 via-transparent to-transparent">
          {renderBrandIcon("h-10 w-10", "h-5 w-5")}
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight text-zinc-100 truncate">
              {branding.title}
            </p>
            <p className="text-[11px] font-medium text-yellow-400/80 truncate">
              {branding.subtitle}
            </p>
          </div>
        </div>

        <div className="p-4 pb-2">
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            className="flex w-full items-center justify-between rounded-xl border border-zinc-800/90 bg-zinc-900/80 px-3.5 py-2.5 text-xs text-zinc-400 hover:border-yellow-400/40 hover:text-zinc-200 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5 text-yellow-400/80" />
              Quick search...
            </span>
            <kbd className="rounded-md bg-zinc-800 px-1.5 py-0.5 text-[10px] font-mono text-zinc-400">
              Ctrl K
            </kbd>
          </button>
        </div>

        <div className="px-5 pt-3 pb-1">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Workspace Modules
          </p>
        </div>

        <nav className="flex-1 space-y-1.5 px-3 py-2 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "group flex items-center gap-3.5 rounded-xl px-3.5 py-3 text-sm font-medium transition-all",
                  active
                    ? "bg-gradient-to-r from-yellow-400/20 via-yellow-400/10 to-transparent text-yellow-300 border border-yellow-400/35 shadow-sm shadow-yellow-950/20"
                    : "text-zinc-400 hover:bg-zinc-900/90 hover:text-zinc-100 border border-transparent"
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-lg transition-colors",
                    active ? "bg-yellow-400/20" : "bg-zinc-900 group-hover:bg-zinc-800"
                  )}
                >
                  <item.icon
                    className={cn(
                      "h-4 w-4 transition-colors",
                      active ? "text-yellow-300" : item.color
                    )}
                  />
                </span>
                <span className="flex-1 truncate">{item.label}</span>
                {active && (
                  <span className="h-1.5 w-1.5 rounded-full bg-yellow-400 shrink-0" />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-zinc-800/80 p-3.5 space-y-2.5 bg-zinc-950/70">
          <button
            type="button"
            onClick={() => {
              setDraftTitle(branding.title);
              setDraftSubtitle(branding.subtitle);
              setDraftIconUrl(branding.iconUrl);
              setSettingsOpen(true);
            }}
            className="flex w-full items-center gap-3 rounded-xl border border-zinc-800/70 bg-zinc-900/50 px-3.5 py-2.5 text-xs font-medium text-zinc-300 hover:border-yellow-400/35 hover:bg-zinc-900 hover:text-yellow-200 transition-colors cursor-pointer"
          >
            <Settings className="h-4 w-4 text-yellow-400/80" />
            Workspace Settings
          </button>

          <div className="flex items-center justify-between gap-2 rounded-xl bg-zinc-900/80 px-3.5 py-2.5 border border-zinc-800/80">
            <div className="min-w-0">
              <p className="text-xs font-medium text-zinc-200 truncate">
                {userEmail || "Authenticated"}
              </p>
              <p className="text-[10px] text-emerald-400 flex items-center gap-1 mt-0.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 inline-block" />
                Connected
              </p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              className="rounded-lg p-2 text-zinc-400 hover:bg-rose-500/15 hover:text-rose-400 transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-72 flex flex-col min-h-screen min-w-0">
        {/* Sticky Top Header (Mobile + Desktop) */}
        <header className="sticky top-0 z-20 flex h-14 md:h-16 items-center justify-between gap-3 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md px-4 md:px-6">
          <div className="flex items-center gap-2.5 md:hidden min-w-0">
            {renderBrandIcon("h-8 w-8", "h-4 w-4")}
            <span className="text-sm font-semibold text-zinc-100 truncate">{branding.title}</span>
          </div>

          <div className="hidden md:flex items-center text-xs text-zinc-400">
            <span className="font-medium text-zinc-200">
              {NAV_ITEMS.find((n) => (n.href === "/" ? pathname === "/" : pathname.startsWith(n.href)))
                ?.label ?? "Workspace"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label="Search workspace"
              className="inline-flex h-10 md:h-9 items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 text-xs text-zinc-400 hover:text-zinc-100 cursor-pointer"
            >
              <Search className="h-4 w-4" />
              <span className="hidden sm:inline">Search</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle menu"
              className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/70 text-zinc-300 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-b border-zinc-800 bg-zinc-950 px-4 py-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium",
                    active ? "bg-yellow-400/15 text-yellow-300" : "text-zinc-400"
                  )}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setDraftTitle(branding.title);
                setDraftSubtitle(branding.subtitle);
                setDraftIconUrl(branding.iconUrl);
                setSettingsOpen(true);
              }}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-zinc-300 hover:bg-zinc-900 cursor-pointer"
            >
              <Settings className="h-4 w-4" />
              Workspace Settings
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-rose-400 hover:bg-zinc-900 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              Sign Out ({userEmail || "User"})
            </button>
          </div>
        )}

        {/* Page Body */}
        <main className="flex-1 p-4 md:p-6 pb-24 md:pb-8 w-full">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-zinc-800/90 bg-zinc-950/95 backdrop-blur-md grid grid-cols-6 px-1 py-1">
        {NAV_ITEMS.map((item) => {
          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-[48px] rounded-lg text-[10px] font-medium transition-colors",
                active ? "text-yellow-400" : "text-zinc-500 hover:text-zinc-300"
              )}
            >
              <item.icon className="h-4 w-4" />
              <span className="truncate max-w-[54px]">{item.label.split(" ")[0]}</span>
            </Link>
          );
        })}
      </nav>

      {/* Workspace Branding Settings Modal */}
      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Workspace Settings"
        description="Customize your workspace title, subtitle, and sidebar/tab icon."
      >
        <form onSubmit={handleSaveBranding} className="space-y-4">
          <div>
            <Label>Workspace Title</Label>
            <Input
              required
              placeholder="Dynamic Desk"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
            />
          </div>

          <div>
            <Label>Subtitle</Label>
            <Input
              placeholder="Cold Email & Social Ops"
              value={draftSubtitle}
              onChange={(e) => setDraftSubtitle(e.target.value)}
            />
          </div>

          <div>
            <Label>Custom Icon (Upload Image or Paste URL)</Label>
            <div className="flex items-center gap-3">
              {draftIconUrl ? (
                <img
                  src={draftIconUrl}
                  alt="Preview"
                  className="h-11 w-11 rounded-xl object-cover border border-zinc-700 shrink-0"
                />
              ) : (
                <div className="h-11 w-11 flex items-center justify-center rounded-xl bg-yellow-400/15 border border-yellow-400/30 text-yellow-400 shrink-0">
                  <Layers className="h-5 w-5" />
                </div>
              )}
              <Input
                placeholder="https://... or upload an image"
                value={draftIconUrl}
                onChange={(e) => setDraftIconUrl(e.target.value)}
              />
              <input
                ref={iconFileRef}
                type="file"
                accept="image/*"
                onChange={handleIconUpload}
                className="hidden"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => iconFileRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                Upload
              </Button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={handleResetBranding}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Default
            </Button>
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" onClick={() => setSettingsOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Settings</Button>
            </div>
          </div>

          {/* Danger Zone: Reset Data */}
          <div className="mt-5 border-t border-zinc-800/80 pt-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-rose-400">
              <AlertTriangle className="h-4 w-4" />
              Danger Zone — Reset Data
            </div>
            <p className="text-[11px] text-zinc-400">
              Clear your Email Vault if you uploaded a wrong CSV, or reset all workspace data.
            </p>

            {!resetScope ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-amber-500/40 text-amber-300 hover:bg-amber-500/15"
                  onClick={() => {
                    setResetScope("emails");
                    setResetConfirmText("");
                  }}
                >
                  Reset Email Vault
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    setResetScope("all");
                    setResetConfirmText("");
                  }}
                >
                  Factory Reset (All Data)
                </Button>
              </div>
            ) : (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/20 p-3 space-y-3">
                <p className="text-xs text-rose-200">
                  {resetScope === "emails"
                    ? "This will permanently delete all Email Accounts, Batches, and Email Health Logs."
                    : "This will permanently delete ALL Emails, Batches, Leads, Templates, Social Posts, Events, and Notes."}
                </p>
                <div>
                  <Label className="text-rose-300">Type RESET to confirm</Label>
                  <Input
                    placeholder="RESET"
                    value={resetConfirmText}
                    onChange={(e) => setResetConfirmText(e.target.value)}
                    className="border-rose-500/40"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setResetScope(null);
                      setResetConfirmText("");
                    }}
                  >
                    Back
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    disabled={resetConfirmText.trim() !== "RESET" || resetting}
                    onClick={handleExecuteReset}
                  >
                    {resetting ? "Resetting..." : "Confirm Reset"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </form>
      </Modal>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  );
}
