import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const NIL_UUID = "00000000-0000-0000-0000-000000000000";

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const scope = body.scope as "emails" | "leads" | "all";
  const confirmText = String(body.confirmText || "").trim();

  if (confirmText !== "RESET") {
    return NextResponse.json(
      { error: 'Please type "RESET" to confirm.' },
      { status: 400 }
    );
  }

  if (scope !== "emails" && scope !== "leads" && scope !== "all") {
    return NextResponse.json({ error: "Invalid reset scope." }, { status: 400 });
  }

  if (scope === "leads") {
    const { error: leadsErr } = await supabase
      .from("leads")
      .delete()
      .neq("id", NIL_UUID);
    if (leadsErr) return NextResponse.json({ error: leadsErr.message }, { status: 400 });
    return NextResponse.json({ ok: true, scope: "leads" });
  }

  if (scope === "emails") {
    const { error: logsErr } = await supabase
      .from("email_health_logs")
      .delete()
      .neq("id", NIL_UUID);
    if (logsErr) return NextResponse.json({ error: logsErr.message }, { status: 400 });

    const { error: accErr } = await supabase
      .from("email_accounts")
      .delete()
      .neq("id", NIL_UUID);
    if (accErr) return NextResponse.json({ error: accErr.message }, { status: 400 });

    const { error: batchErr } = await supabase
      .from("email_batches")
      .delete()
      .neq("id", NIL_UUID);
    if (batchErr) return NextResponse.json({ error: batchErr.message }, { status: 400 });

    return NextResponse.json({ ok: true, scope: "emails" });
  }

  // Factory reset: delete all shared workspace tables in dependency-safe order
  const tables = [
    "email_health_logs",
    "template_usage_logs",
    "leads",
    "email_accounts",
    "email_batches",
    "email_templates",
    "social_posts",
    "calendar_events",
    "notes",
  ];

  for (const table of tables) {
    const { error } = await supabase.from(table).delete().neq("id", NIL_UUID);
    if (error) {
      return NextResponse.json(
        { error: `Failed to clear ${table}: ${error.message}` },
        { status: 400 }
      );
    }
  }

  return NextResponse.json({ ok: true, scope: "all" });
}
