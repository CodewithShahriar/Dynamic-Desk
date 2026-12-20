import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getTodayISO } from "@/lib/utils";
import type { EmailAccount } from "@/types/database";

export async function PATCH(
  request: Request,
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

  const body = await request.json();

  if (body.action === "increment" || body.action === "decrement") {
    const today = getTodayISO();
    const { data: accounts, error: accErr } = await supabase
      .from("email_accounts")
      .select("*")
      .eq("batch_id", id)
      .eq("health_status", "Active")
      .order("created_at", { ascending: true });

    if (accErr) {
      return NextResponse.json({ error: accErr.message }, { status: 500 });
    }

    const activeList = (accounts ?? []) as EmailAccount[];
    if (activeList.length === 0) {
      return NextResponse.json(
        { error: "No active accounts in this batch." },
        { status: 400 }
      );
    }

    if (body.action === "increment") {
      const target =
        activeList.find(
          (a) => (a.last_sent_date === today ? a.sent_today : 0) < a.daily_cap
        ) || activeList[0];

      const currentSent = target.last_sent_date === today ? target.sent_today : 0;
      const nextSent = currentSent + 1;

      const { data: updated, error: updErr } = await supabase
        .from("email_accounts")
        .update({ sent_today: nextSent, last_sent_date: today })
        .eq("id", target.id)
        .select("*")
        .single();

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 400 });
      }

      await supabase.from("email_health_logs").insert({
        user_id: user.id,
        email_account_id: target.id,
        event_type: "sent",
        delta: 1,
        log_date: today,
        note: "Batch counter +1",
      });

      return NextResponse.json({ updatedAccount: updated });
    } else {
      const target = [...activeList]
        .reverse()
        .find((a) => (a.last_sent_date === today ? a.sent_today : 0) > 0);

      if (!target) {
        return NextResponse.json({ error: "Batch counter is already 0." }, { status: 400 });
      }

      const currentSent = target.last_sent_date === today ? target.sent_today : 0;
      const nextSent = Math.max(0, currentSent - 1);

      const { data: updated, error: updErr } = await supabase
        .from("email_accounts")
        .update({ sent_today: nextSent, last_sent_date: today })
        .eq("id", target.id)
        .select("*")
        .single();

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 400 });
      }

      await supabase.from("email_health_logs").insert({
        user_id: user.id,
        email_account_id: target.id,
        event_type: "decremented",
        delta: -1,
        log_date: today,
        note: "Batch counter -1",
      });

      return NextResponse.json({ updatedAccount: updated });
    }
  }

  const { data, error } = await supabase
    .from("email_batches")
    .update({
      ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
      ...(body.batch_number !== undefined ? { batch_number: Number(body.batch_number) } : {}),
      ...(body.color !== undefined ? { color: body.color } : {}),
      ...(body.description !== undefined ? { description: body.description } : {}),
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json(data);
}

export async function DELETE(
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

  const { error } = await supabase.from("email_batches").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
