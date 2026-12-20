import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { decryptSecret } from "@/lib/crypto";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("email_accounts")
    .select("password_encrypted, app_password_encrypted")
    .eq("id", id)
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  try {
    return NextResponse.json({
      password: decryptSecret(data.password_encrypted || ""),
      app_password: decryptSecret(data.app_password_encrypted || ""),
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to decrypt credentials. Check ENCRYPTION_KEY." },
      { status: 500 }
    );
  }
}
