import { createClient } from "@/lib/supabase/server";
import { NotesClient } from "@/components/notes/NotesClient";
import type { Note } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function NotesPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; action?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();

  const { data } = await supabase
    .from("notes")
    .select("*")
    .order("is_pinned", { ascending: false })
    .order("updated_at", { ascending: false });

  return (
    <NotesClient
      initialNotes={(data ?? []) as Note[]}
      initialSelectedId={params.id}
      openNewOnMount={params.action === "new"}
    />
  );
}
