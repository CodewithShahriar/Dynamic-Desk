import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!q) {
    return NextResponse.json({ emails: [], leads: [], templates: [], notes: [] });
  }

  const pattern = `%${q}%`;

  const [emailsRes, leadsRes, templatesRes, notesRes] = await Promise.all([
    supabase
      .from("email_accounts")
      .select("id, name, email_address, warmup_stage, health_status")
      .or(`name.ilike.${pattern},email_address.ilike.${pattern}`)
      .limit(5),
    supabase
      .from("leads")
      .select("id, company_name, email_address, status, niche")
      .or(`company_name.ilike.${pattern},email_address.ilike.${pattern},niche.ilike.${pattern}`)
      .limit(5),
    supabase
      .from("email_templates")
      .select("id, title, category, subject")
      .or(`title.ilike.${pattern},subject.ilike.${pattern},category.ilike.${pattern}`)
      .limit(5),
    supabase
      .from("notes")
      .select("id, title, category, is_pinned")
      .or(`title.ilike.${pattern},content.ilike.${pattern},category.ilike.${pattern}`)
      .limit(5),
  ]);

  return NextResponse.json({
    emails: emailsRes.data ?? [],
    leads: leadsRes.data ?? [],
    templates: templatesRes.data ?? [],
    notes: notesRes.data ?? [],
  });
}
