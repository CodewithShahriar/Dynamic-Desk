"use client";

import * as React from "react";
import {
  Plus,
  Search,
  Pin,
  Trash2,
  Eye,
  Edit3,
  Check,
  Loader2,
  ArrowLeft,
  Tag,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { cn, formatShortDate } from "@/lib/utils";
import type { Note } from "@/types/database";

const NOTE_CATEGORIES = ["All", "Instructions", "SOP", "Meeting Notes", "Quick Drafts"];

function renderSimpleMarkdown(md: string): React.ReactNode {
  const lines = md.split("\n");
  return lines.map((line, i) => {
    if (line.startsWith("### ")) {
      return (
        <h3 key={i} className="text-base font-semibold text-zinc-100 mt-4 mb-1">
          {line.slice(4)}
        </h3>
      );
    }
    if (line.startsWith("## ")) {
      return (
        <h2 key={i} className="text-lg font-bold text-zinc-100 mt-5 mb-1.5">
          {line.slice(3)}
        </h2>
      );
    }
    if (line.startsWith("# ")) {
      return (
        <h1 key={i} className="text-xl font-bold text-zinc-100 mt-5 mb-2">
          {line.slice(2)}
        </h1>
      );
    }
    if (line.startsWith("> ")) {
      return (
        <blockquote
          key={i}
          className="border-l-2 border-indigo-500/60 pl-3 py-0.5 text-zinc-400 italic my-1.5"
        >
          {line.slice(2)}
        </blockquote>
      );
    }
    if (line.startsWith("- ") || line.startsWith("* ")) {
      return (
        <li key={i} className="ml-4 list-disc text-zinc-300 my-0.5">
          {formatInline(line.slice(2))}
        </li>
      );
    }
    if (line.trim() === "") {
      return <div key={i} className="h-3" />;
    }
    return (
      <p key={i} className="text-sm text-zinc-300 leading-relaxed my-1">
        {formatInline(line)}
      </p>
    );
  });
}

function formatInline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-zinc-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-xs text-indigo-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

export function NotesClient({
  initialNotes,
  initialSelectedId,
  openNewOnMount = false,
}: {
  initialNotes: Note[];
  initialSelectedId?: string;
  openNewOnMount?: boolean;
}) {
  const { toast } = useToast();
  const [notes, setNotes] = React.useState<Note[]>(initialNotes);
  const [search, setSearch] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState("All");
  const [selectedId, setSelectedId] = React.useState<string | null>(
    initialSelectedId || initialNotes[0]?.id || null
  );
  const [previewMode, setPreviewMode] = React.useState(false);
  const [saveState, setSaveState] = React.useState<"saved" | "saving" | "idle">("saved");
  const [mobileShowEditor, setMobileShowEditor] = React.useState(Boolean(initialSelectedId));

  // Local editor state for selected note
  const selectedNote = React.useMemo(
    () => notes.find((n) => n.id === selectedId) || null,
    [notes, selectedId]
  );

  const [title, setTitle] = React.useState(selectedNote?.title || "");
  const [content, setContent] = React.useState(selectedNote?.content || "");
  const [category, setCategory] = React.useState(selectedNote?.category || "Quick Drafts");
  const [tagsInput, setTagsInput] = React.useState((selectedNote?.tags || []).join(", "));

  React.useEffect(() => {
    if (selectedNote) {
      setTitle(selectedNote.title);
      setContent(selectedNote.content);
      setCategory(selectedNote.category);
      setTagsInput((selectedNote.tags || []).join(", "));
      setSaveState("saved");
    }
  }, [selectedNote?.id]);

  const handleCreateNote = React.useCallback(async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("notes")
      .insert({
        title: "Untitled Note",
        content: "",
        category: categoryFilter !== "All" ? categoryFilter : "Quick Drafts",
        tags: [],
        is_pinned: false,
      })
      .select("*")
      .single();

    if (error) {
      toast({ title: "Could not create note", description: error.message, type: "error" });
      return;
    }

    const created = data as Note;
    setNotes((prev) => [created, ...prev]);
    setSelectedId(created.id);
    setMobileShowEditor(true);
    setPreviewMode(false);
  }, [categoryFilter, toast]);

  React.useEffect(() => {
    if (openNewOnMount) {
      handleCreateNote();
    }
  }, [openNewOnMount, handleCreateNote]);

  // Debounced auto-save
  React.useEffect(() => {
    if (!selectedNote) return;
    const parsedTags = tagsInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const changed =
      title !== selectedNote.title ||
      content !== selectedNote.content ||
      category !== selectedNote.category ||
      parsedTags.join(",") !== (selectedNote.tags || []).join(",");

    if (!changed) return;

    setSaveState("saving");
    const timer = setTimeout(async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("notes")
        .update({
          title: title.trim() || "Untitled Note",
          content,
          category,
          tags: parsedTags,
        })
        .eq("id", selectedNote.id)
        .select("*")
        .single();

      if (!error && data) {
        setNotes((prev) => prev.map((n) => (n.id === selectedNote.id ? (data as Note) : n)));
        setSaveState("saved");
      }
    }, 650);

    return () => clearTimeout(timer);
  }, [title, content, category, tagsInput, selectedNote]);

  const handleTogglePin = async (note: Note) => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("notes")
      .update({ is_pinned: !note.is_pinned })
      .eq("id", note.id)
      .select("*")
      .single();

    if (!error && data) {
      setNotes((prev) => prev.map((n) => (n.id === note.id ? (data as Note) : n)));
    }
  };

  const handleDeleteNote = async (id: string) => {
    if (!confirm("Delete this note?")) return;
    const supabase = createClient();
    const { error } = await supabase.from("notes").delete().eq("id", id);
    if (!error) {
      const remaining = notes.filter((n) => n.id !== id);
      setNotes(remaining);
      if (selectedId === id) {
        setSelectedId(remaining[0]?.id || null);
        setMobileShowEditor(false);
      }
      toast({ title: "Note deleted", type: "info" });
    }
  };

  const filteredNotes = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (categoryFilter !== "All" && n.category !== categoryFilter) return false;
        if (q) {
          return (
            n.title.toLowerCase().includes(q) ||
            n.content.toLowerCase().includes(q) ||
            n.tags.some((t) => t.toLowerCase().includes(q))
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
        return b.updated_at.localeCompare(a.updated_at);
      });
  }, [notes, search, categoryFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            Notion-Style Notes &amp; SOPs
          </h1>
          <p className="text-sm text-zinc-400">
            Markdown knowledge base with pinned docs and instant auto-save.
          </p>
        </div>
        <Button size="sm" onClick={handleCreateNote}>
          <Plus className="h-3.5 w-3.5" />
          New Note
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[580px]">
        {/* Notes Sidebar List */}
        <div
          className={cn(
            "lg:col-span-4 rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-3 flex flex-col gap-3",
            mobileShowEditor ? "hidden lg:flex" : "flex"
          )}
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
            <Input
              placeholder="Search notes & tags..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {NOTE_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={cn(
                  "shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors",
                  categoryFilter === cat
                    ? "border-yellow-400/50 bg-yellow-400/15 text-yellow-300"
                    : "border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:text-zinc-200"
                )}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-1.5 overflow-y-auto max-h-[460px]">
            {filteredNotes.length === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-500">No notes found.</p>
            ) : (
              filteredNotes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(n.id);
                    setMobileShowEditor(true);
                  }}
                  className={cn(
                    "w-full text-left rounded-xl border p-3 transition-colors cursor-pointer",
                    n.id === selectedId
                      ? "border-yellow-400/40 bg-yellow-950/20"
                      : "border-zinc-800/60 bg-zinc-950/50 hover:border-zinc-700"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-100 truncate">
                      {n.title || "Untitled Note"}
                    </span>
                    {n.is_pinned && <Pin className="h-3 w-3 text-amber-400 shrink-0" />}
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-500 line-clamp-1">
                    {n.content || "Empty note..."}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-[10px] text-zinc-500">
                    <Badge variant="outline" className="text-[10px] px-2 py-0">
                      {n.category}
                    </Badge>
                    <span>{formatShortDate(n.updated_at)}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Markdown Editor Pane */}
        <div
          className={cn(
            "lg:col-span-8 rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-4 flex flex-col gap-3",
            mobileShowEditor ? "flex" : "hidden lg:flex"
          )}
        >
          {!selectedNote ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-16">
              <p className="text-sm font-medium text-zinc-300">Select or create a note</p>
              <p className="mt-1 text-xs text-zinc-500">
                Store outreach SOPs, client instructions, and meeting notes.
              </p>
              <Button size="sm" className="mt-4" onClick={handleCreateNote}>
                <Plus className="h-4 w-4" />
                Create First Note
              </Button>
            </div>
          ) : (
            <>
              {/* Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 pb-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMobileShowEditor(false)}
                    className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-300"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <Select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="h-9 w-36 text-xs"
                  >
                    {NOTE_CATEGORIES.filter((c) => c !== "All").map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                  <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                    {saveState === "saving" ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin text-indigo-400" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" />
                        Saved
                      </>
                    )}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setPreviewMode((v) => !v)}
                  >
                    {previewMode ? (
                      <>
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        Preview
                      </>
                    )}
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedNote.is_pinned ? "primary" : "outline"}
                    onClick={() => handleTogglePin(selectedNote)}
                    title="Pin note"
                  >
                    <Pin className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleDeleteNote(selectedNote.id)}
                    className="text-rose-400 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              {/* Title & Tags */}
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Note title..."
                className="bg-transparent text-lg font-bold text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
              />

              <div className="flex items-center gap-2 text-xs text-zinc-500">
                <Tag className="h-3.5 w-3.5 shrink-0" />
                <input
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="Tags (comma-separated, e.g. warmup, sop, client)"
                  className="flex-1 bg-transparent text-xs text-zinc-300 placeholder:text-zinc-600 focus:outline-none"
                />
              </div>

              {/* Editor / Preview */}
              {previewMode ? (
                <div className="flex-1 rounded-xl border border-zinc-800/70 bg-zinc-950/60 p-4 overflow-y-auto min-h-[360px]">
                  {content ? (
                    renderSimpleMarkdown(content)
                  ) : (
                    <p className="text-xs text-zinc-500">Nothing to preview yet.</p>
                  )}
                </div>
              ) : (
                <textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Write in Markdown... (# Heading, **bold**, `code`, - bullet, > quote)"
                  className="flex-1 min-h-[360px] w-full resize-none rounded-xl border border-zinc-800/70 bg-zinc-950/60 p-4 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none font-mono leading-relaxed"
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
