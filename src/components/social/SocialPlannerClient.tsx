"use client";

import * as React from "react";
import {
  Plus,
  Copy,
  ExternalLink,
  Calendar as CalendarIcon,
  LayoutGrid,
  List,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Trash2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn, formatShortDate, getTodayISO } from "@/lib/utils";
import type {
  CalendarEvent,
  CalendarEventType,
  SocialPlatform,
  SocialPost,
  SocialPostStatus,
} from "@/types/database";

const PIPELINE_STATUSES: SocialPostStatus[] = [
  "Idea",
  "Design Ready",
  "Caption Ready",
  "Scheduled",
  "Posted",
];

const PLATFORM_COLORS: Record<SocialPlatform, "info" | "purple" | "warning" | "default"> = {
  LinkedIn: "info",
  Facebook: "purple",
  Instagram: "warning",
  X: "default",
};

export function SocialPlannerClient({
  initialPosts,
  initialEvents,
}: {
  initialPosts: SocialPost[];
  initialEvents: CalendarEvent[];
}) {
  const { toast } = useToast();
  const [posts, setPosts] = React.useState<SocialPost[]>(initialPosts);
  const [events, setEvents] = React.useState<CalendarEvent[]>(initialEvents);
  const [tab, setTab] = React.useState<"posts" | "calendar">("posts");
  const [viewMode, setViewMode] = React.useState<"kanban" | "list">("kanban");

  // Month cursor for calendar
  const [monthDate, setMonthDate] = React.useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  // Post modal
  const [postModalOpen, setPostModalOpen] = React.useState(false);
  const [editingPost, setEditingPost] = React.useState<SocialPost | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [postTitle, setPostTitle] = React.useState("");
  const [postPlatform, setPostPlatform] = React.useState<SocialPlatform>("LinkedIn");
  const [postDate, setPostDate] = React.useState(getTodayISO());
  const [postStatus, setPostStatus] = React.useState<SocialPostStatus>("Idea");
  const [postCaption, setPostCaption] = React.useState("");
  const [postHashtags, setPostHashtags] = React.useState("");
  const [postDesignLink, setPostDesignLink] = React.useState("");

  // Event modal
  const [eventModalOpen, setEventModalOpen] = React.useState(false);
  const [eventTitle, setEventTitle] = React.useState("");
  const [eventDate, setEventDate] = React.useState(getTodayISO());
  const [eventType, setEventType] = React.useState<CalendarEventType>("Holiday");
  const [eventColor, setEventColor] = React.useState("#f59e0b");
  const [eventNotes, setEventNotes] = React.useState("");

  const openAddPost = (defaultStatus: SocialPostStatus = "Idea") => {
    setEditingPost(null);
    setPostTitle("");
    setPostPlatform("LinkedIn");
    setPostDate(getTodayISO());
    setPostStatus(defaultStatus);
    setPostCaption("");
    setPostHashtags("#DynamicBPO #Outsourcing #CustomerSupport");
    setPostDesignLink("");
    setPostModalOpen(true);
  };

  const openEditPost = (post: SocialPost) => {
    setEditingPost(post);
    setPostTitle(post.title);
    setPostPlatform(post.platform);
    setPostDate(post.publish_date || "");
    setPostStatus(post.status);
    setPostCaption(post.caption);
    setPostHashtags(post.hashtag_group);
    setPostDesignLink(post.design_link || "");
    setPostModalOpen(true);
  };

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const supabase = createClient();
      const payload = {
        title: postTitle.trim(),
        platform: postPlatform,
        publish_date: postDate || null,
        status: postStatus,
        caption: postCaption.trim(),
        hashtag_group: postHashtags.trim(),
        design_link: postDesignLink.trim() || null,
      };

      if (editingPost) {
        const { data, error } = await supabase
          .from("social_posts")
          .update(payload)
          .eq("id", editingPost.id)
          .select("*")
          .single();
        if (error) throw error;
        setPosts((prev) => prev.map((p) => (p.id === editingPost.id ? (data as SocialPost) : p)));
        toast({ title: "Post updated", type: "success" });
      } else {
        const { data, error } = await supabase
          .from("social_posts")
          .insert(payload)
          .select("*")
          .single();
        if (error) throw error;
        setPosts((prev) => [data as SocialPost, ...prev]);
        toast({ title: "Post added to bank", type: "success" });
      }
      setPostModalOpen(false);
    } catch (err) {
      toast({
        title: "Failed to save post",
        description: err instanceof Error ? err.message : "Database error",
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleStatusMove = async (post: SocialPost, nextStatus: SocialPostStatus) => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("social_posts")
      .update({ status: nextStatus })
      .eq("id", post.id)
      .select("*")
      .single();
    if (!error && data) {
      setPosts((prev) => prev.map((p) => (p.id === post.id ? (data as SocialPost) : p)));
    }
  };

  const handleDeletePost = async (id: string) => {
    if (!confirm("Delete this social post?")) return;
    const supabase = createClient();
    const { error } = await supabase.from("social_posts").delete().eq("id", id);
    if (!error) {
      setPosts((prev) => prev.filter((p) => p.id !== id));
      toast({ title: "Post deleted", type: "info" });
    }
  };

  const handleCopyCaption = async (post: SocialPost) => {
    const combined = [post.caption, post.hashtag_group].filter(Boolean).join("\n\n");
    await navigator.clipboard.writeText(combined);
    toast({ title: "Caption + Hashtags copied", type: "success" });
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("calendar_events")
        .insert({
          title: eventTitle.trim(),
          event_date: eventDate,
          event_type: eventType,
          color: eventColor,
          notes: eventNotes.trim() || null,
        })
        .select("*")
        .single();
      if (error) throw error;
      setEvents((prev) =>
        [...prev, data as CalendarEvent].sort((a, b) => a.event_date.localeCompare(b.event_date))
      );
      setEventModalOpen(false);
      setEventTitle("");
      setEventNotes("");
      toast({ title: "Calendar event added", type: "success" });
    } catch (err) {
      toast({
        title: "Failed to add event",
        description: err instanceof Error ? err.message : "Database error",
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEvent = async (id: string) => {
    const supabase = createClient();
    const { error } = await supabase.from("calendar_events").delete().eq("id", id);
    if (!error) {
      setEvents((prev) => prev.filter((ev) => ev.id !== id));
      toast({ title: "Event removed", type: "info" });
    }
  };

  // Calendar grid computation
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthLabel = monthDate.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  const calendarCells = React.useMemo(() => {
    const cells: Array<{ dateStr: string | null; day: number | null }> = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ dateStr: null, day: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(month + 1).padStart(2, "0");
      const dd = String(d).padStart(2, "0");
      cells.push({ dateStr: `${year}-${mm}-${dd}`, day: d });
    }
    return cells;
  }, [year, month, firstDayOfWeek, daysInMonth]);

  const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;
  const agendaItems = React.useMemo(() => {
    const evs = events
      .filter((e) => e.event_date.startsWith(monthPrefix))
      .map((e) => ({
        id: e.id,
        date: e.event_date,
        title: e.title,
        kind: "event" as const,
        meta: e.event_type,
        color: e.color,
      }));
    const ps = posts
      .filter((p) => p.publish_date && p.publish_date.startsWith(monthPrefix))
      .map((p) => ({
        id: p.id,
        date: p.publish_date!,
        title: p.title,
        kind: "post" as const,
        meta: `${p.platform} · ${p.status}`,
        color: "#6366f1",
      }));
    return [...evs, ...ps].sort((a, b) => a.date.localeCompare(b.date));
  }, [events, posts, monthPrefix]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            Social Media Planner &amp; Calendar
          </h1>
          <p className="text-sm text-zinc-400">
            Manage weekly post pipeline, holidays/dibosh, and one-click caption copying.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => setEventModalOpen(true)}>
            <CalendarIcon className="h-3.5 w-3.5" />
            Add Holiday / Event
          </Button>
          <Button size="sm" onClick={() => openAddPost("Idea")}>
            <Plus className="h-3.5 w-3.5" />
            New Post
          </Button>
        </div>
      </div>

      {/* Tabs & View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-zinc-800 bg-zinc-900/70 p-1">
          <button
            type="button"
            onClick={() => setTab("posts")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              tab === "posts" ? "bg-yellow-400 text-zinc-950 font-semibold" : "text-zinc-400 hover:text-zinc-200"
            )}
          >
            Weekly Post Bank ({posts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("calendar")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              tab === "calendar"
                ? "bg-yellow-400 text-zinc-950 font-semibold"
                : "text-zinc-400 hover:text-zinc-200"
            )}
          >
            Holiday &amp; Event Calendar
          </button>
        </div>

        {tab === "posts" && (
          <div className="inline-flex rounded-xl border border-zinc-800 bg-zinc-900/70 p-1">
            <button
              type="button"
              onClick={() => setViewMode("kanban")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs cursor-pointer",
                viewMode === "kanban" ? "bg-zinc-800 text-zinc-100" : "text-zinc-400"
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs cursor-pointer",
                viewMode === "list" ? "bg-zinc-800 text-zinc-100" : "text-zinc-400"
              )}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
          </div>
        )}
      </div>

      {/* POST BANK TAB */}
      {tab === "posts" ? (
        viewMode === "kanban" ? (
          <div className="grid grid-flow-col auto-cols-[minmax(17rem,22rem)] gap-4 overflow-x-auto -mx-4 px-4 pb-2 md:mx-0 md:grid-flow-row md:auto-cols-auto md:grid-cols-3 md:overflow-visible md:px-0 md:pb-0 xl:grid-cols-5">
            {PIPELINE_STATUSES.map((colStatus) => {
              const colPosts = posts.filter((p) => p.status === colStatus);
              return (
                <div
                  key={colStatus}
                  className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-3 flex flex-col gap-3 min-h-[260px]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-200">
                      {colStatus} ({colPosts.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => openAddPost(colStatus)}
                      className="rounded-md p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {colPosts.map((post) => (
                      <Card key={post.id} className="p-3 space-y-2.5 bg-zinc-950/70">
                        <div className="flex items-start justify-between gap-2">
                          <Badge variant={PLATFORM_COLORS[post.platform]}>{post.platform}</Badge>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditPost(post)}
                              className="p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePost(post.id)}
                              className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <p className="text-xs font-semibold text-zinc-100">{post.title}</p>
                        {post.publish_date && (
                          <p className="text-[11px] text-zinc-500">
                            Publish: {formatShortDate(post.publish_date)}
                          </p>
                        )}

                        <div className="flex items-center gap-1.5 pt-1">
                          <Button
                            size="sm"
                            variant="secondary"
                            className="flex-1 h-8 text-[11px]"
                            onClick={() => handleCopyCaption(post)}
                          >
                            <Copy className="h-3 w-3" />
                            Copy
                          </Button>
                          {post.design_link && (
                            <a
                              href={post.design_link}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-100"
                              title="Open Canva/Figma"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>

                        <select
                          value={post.status}
                          onChange={(e) =>
                            handleStatusMove(post, e.target.value as SocialPostStatus)
                          }
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300"
                        >
                          {PIPELINE_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              Move to: {st}
                            </option>
                          ))}
                        </select>
                      </Card>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-2.5">
            {posts.length === 0 ? (
              <Card className="p-10 text-center text-sm text-zinc-500">
                No social posts yet. Click &ldquo;New Post&rdquo; to create one.
              </Card>
            ) : (
              posts.map((post) => (
                <Card
                  key={post.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant={PLATFORM_COLORS[post.platform]}>{post.platform}</Badge>
                      <Badge variant="outline">{post.status}</Badge>
                      <span className="text-sm font-semibold text-zinc-100">{post.title}</span>
                    </div>
                    <p className="text-xs text-zinc-400 line-clamp-1">{post.caption}</p>
                    <p className="text-[11px] text-zinc-500">
                      {post.publish_date ? formatShortDate(post.publish_date) : "Unscheduled"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button size="sm" variant="secondary" onClick={() => handleCopyCaption(post)}>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Caption
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => openEditPost(post)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </Card>
              ))
            )}
          </div>
        )
      ) : (
        /* CALENDAR TAB */
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-zinc-100">{monthLabel}</h2>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setMonthDate(new Date(year, month - 1, 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const now = new Date();
                  setMonthDate(new Date(now.getFullYear(), now.getMonth(), 1));
                }}
              >
                Today
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setMonthDate(new Date(year, month + 1, 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Desktop Monthly Grid */}
          <div className="hidden md:grid grid-cols-7 rounded-xl border border-zinc-800/80 bg-zinc-900/40 overflow-hidden">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((dayName) => (
              <div
                key={dayName}
                className="border-b border-r last:border-r-0 border-zinc-800/80 bg-zinc-950/70 px-3 py-2 text-xs font-medium text-zinc-400"
              >
                {dayName}
              </div>
            ))}
            {calendarCells.map((cell, idx) => {
              const dayEvents = cell.dateStr
                ? events.filter((e) => e.event_date === cell.dateStr)
                : [];
              const dayPosts = cell.dateStr
                ? posts.filter((p) => p.publish_date === cell.dateStr)
                : [];
              const isToday = cell.dateStr === getTodayISO();

              return (
                <div
                  key={idx}
                  className={cn(
                    "min-h-[104px] border-b border-r border-zinc-800/60 p-2 space-y-1",
                    !cell.day && "bg-zinc-950/40"
                  )}
                >
                  {cell.day && (
                    <>
                      <span
                        className={cn(
                          "inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium",
                          isToday ? "bg-yellow-400 text-zinc-950 font-bold" : "text-zinc-400"
                        )}
                      >
                        {cell.day}
                      </span>
                      <div className="space-y-1">
                        {dayEvents.map((ev) => (
                          <div
                            key={ev.id}
                            className="group flex items-center justify-between rounded px-1.5 py-0.5 text-[10px] font-medium truncate"
                            style={{
                              backgroundColor: `${ev.color}25`,
                              color: ev.color,
                            }}
                          >
                            <span className="truncate">{ev.title}</span>
                            <button
                              type="button"
                              onClick={() => handleDeleteEvent(ev.id)}
                              className="opacity-0 group-hover:opacity-100 ml-1 cursor-pointer"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                        {dayPosts.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => openEditPost(p)}
                            className="w-full text-left rounded bg-indigo-500/20 text-indigo-300 px-1.5 py-0.5 text-[10px] truncate hover:bg-indigo-500/30 cursor-pointer"
                          >
                            {p.platform}: {p.title}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* Mobile Responsive Agenda List */}
          <div className="md:hidden space-y-2.5">
            {agendaItems.length === 0 ? (
              <Card className="p-6 text-center text-xs text-zinc-500">
                No holidays or scheduled posts in {monthLabel}.
              </Card>
            ) : (
              agendaItems.map((item) => (
                <Card key={`${item.kind}-${item.id}`} className="p-3.5 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-zinc-100">{item.title}</p>
                    <p className="text-xs text-zinc-400">
                      {formatShortDate(item.date)} · {item.meta}
                    </p>
                  </div>
                  {item.kind === "event" && (
                    <button
                      type="button"
                      onClick={() => handleDeleteEvent(item.id)}
                      className="p-2 text-zinc-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </Card>
              ))
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Post Modal */}
      <Modal
        open={postModalOpen}
        onClose={() => setPostModalOpen(false)}
        title={editingPost ? "Edit Social Post" : "New Social Post"}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSavePost} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label>Post Title</Label>
              <Input
                required
                placeholder="BPO Cost Savings Carousel"
                value={postTitle}
                onChange={(e) => setPostTitle(e.target.value)}
              />
            </div>
            <div>
              <Label>Platform</Label>
              <Select
                value={postPlatform}
                onChange={(e) => setPostPlatform(e.target.value as SocialPlatform)}
              >
                <option value="LinkedIn">LinkedIn</option>
                <option value="Facebook">Facebook</option>
                <option value="Instagram">Instagram</option>
                <option value="X">X</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label>Publish Date</Label>
              <Input
                type="date"
                value={postDate}
                onChange={(e) => setPostDate(e.target.value)}
              />
            </div>
            <div>
              <Label>Pipeline Status</Label>
              <Select
                value={postStatus}
                onChange={(e) => setPostStatus(e.target.value as SocialPostStatus)}
              >
                {PIPELINE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <Label>Caption</Label>
            <Textarea
              rows={4}
              placeholder="Write your post caption..."
              value={postCaption}
              onChange={(e) => setPostCaption(e.target.value)}
            />
          </div>

          <div>
            <Label>Hashtag Group</Label>
            <Input
              placeholder="#DynamicBPO #CustomerSupport #Outsourcing"
              value={postHashtags}
              onChange={(e) => setPostHashtags(e.target.value)}
            />
          </div>

          <div>
            <Label>Canva / Figma Design Link</Label>
            <Input
              placeholder="https://www.canva.com/design/..."
              value={postDesignLink}
              onChange={(e) => setPostDesignLink(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setPostModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : editingPost ? "Save Changes" : "Create Post"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add Calendar Event Modal */}
      <Modal
        open={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        title="Add Holiday / Special Day"
        description="Mark holidays, dibosh, or campaign dates on the calendar."
      >
        <form onSubmit={handleSaveEvent} className="space-y-4">
          <div>
            <Label>Event Title</Label>
            <Input
              required
              placeholder="e.g. International Mother Language Day"
              value={eventTitle}
              onChange={(e) => setEventTitle(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Date</Label>
              <Input
                required
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
              />
            </div>
            <div>
              <Label>Type</Label>
              <Select
                value={eventType}
                onChange={(e) => setEventType(e.target.value as CalendarEventType)}
              >
                <option value="Holiday">Holiday</option>
                <option value="Special Day">Special Day</option>
                <option value="Campaign">Campaign</option>
                <option value="Reminder">Reminder</option>
              </Select>
            </div>
          </div>

          <div>
            <Label>Badge Color</Label>
            <div className="flex gap-2">
              {["#f59e0b", "#10b981", "#6366f1", "#ec4899", "#ef4444"].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setEventColor(c)}
                  className={cn(
                    "h-7 w-7 rounded-full border-2 cursor-pointer",
                    eventColor === c ? "border-white scale-110" : "border-transparent"
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div>
            <Label>Notes</Label>
            <Textarea
              rows={2}
              value={eventNotes}
              onChange={(e) => setEventNotes(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setEventModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Add Event"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
