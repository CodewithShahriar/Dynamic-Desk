import { createClient } from "@/lib/supabase/server";
import { SocialPlannerClient } from "@/components/social/SocialPlannerClient";
import type { CalendarEvent, SocialPost } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function SocialPage() {
  const supabase = await createClient();

  const [postsRes, eventsRes] = await Promise.all([
    supabase.from("social_posts").select("*").order("publish_date", { ascending: true }),
    supabase.from("calendar_events").select("*").order("event_date", { ascending: true }),
  ]);

  return (
    <SocialPlannerClient
      initialPosts={(postsRes.data ?? []) as SocialPost[]}
      initialEvents={(eventsRes.data ?? []) as CalendarEvent[]}
    />
  );
}
