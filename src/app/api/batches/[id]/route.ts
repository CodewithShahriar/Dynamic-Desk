import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getTodayISO } from "@/lib/utils";
import {
  getBatchFollowUpState,
  parseBatchCycle,
  serializeBatchCycle,
} from "@/lib/batch-cycle";
import type { EmailAccount, EmailBatch } from "@/types/database";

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
  const today = getTodayISO();

  // Handle Follow-up Cycle actions
  if (
    body.action === "start_cycle" ||
    body.action === "complete_fu1" ||
    body.action === "skip_fu1" ||
    body.action === "complete_fu2" ||
    body.action === "reset_cycle"
  ) {
    const { data: batchRow, error: bErr } = await supabase
      .from("email_batches")
      .select("*")
      .eq("id", id)
      .single();

    if (bErr || !batchRow) {
      return NextResponse.json({ error: "Batch not found" }, { status: 404 });
    }

    const batch = batchRow as EmailBatch;
    const currentCycle = parseBatchCycle(batch.description);

    let nextCycle = currentCycle;
    if (body.action === "start_cycle") {
      nextCycle = {
        campaign_date: today,
        fu1_status: "pending",
        fu2_status: "pending",
      };
    } else if (body.action === "reset_cycle") {
      nextCycle = null;
    } else if (currentCycle) {
      if (body.action === "complete_fu1") {
        nextCycle = { ...currentCycle, fu1_status: "done" };
      } else if (body.action === "skip_fu1") {
        nextCycle = { ...currentCycle, fu1_status: "skipped" };
      } else if (body.action === "complete_fu2") {
        nextCycle = { ...currentCycle, fu2_status: "done" };
      }
    }

    const nextDesc = serializeBatchCycle(batch.description, nextCycle);
    const { data: updatedBatch, error: uErr } = await supabase
      .from("email_batches")
      .update({ description: nextDesc || null })
      .eq("id", id)
      .select("*")
      .single();

    if (uErr) {
      return NextResponse.json({ error: uErr.message }, { status: 400 });
    }

    return NextResponse.json({ updatedBatch });
  }

  if (body.action === "increment" || body.action === "decrement" || body.action === "set_total") {
    const [batchRes, accountsRes] = await Promise.all([
      supabase.from("email_batches").select("*").eq("id", id).single(),
      supabase
        .from("email_accounts")
        .select("*")
        .eq("batch_id", id)
        .eq("health_status", "Active")
        .order("created_at", { ascending: true }),
    ]);

    if (accountsRes.error) {
      return NextResponse.json({ error: accountsRes.error.message }, { status: 500 });
    }

    const batch = batchRes.data as EmailBatch | null;
    const currentCycle = parseBatchCycle(batch?.description);
    const fuState = getBatchFollowUpState(currentCycle, today);

    if (
      (body.action === "increment" || (body.action === "set_total" && Number(body.total) > 0)) &&
      fuState.followUpOnlyToday
    ) {
      return NextResponse.json(
        {
          error:
            "Follow-up Only Today! Complete or skip the due follow-up before sending new emails from this batch.",
        },
        { status: 400 }
      );
    }

    const activeList = (accountsRes.data ?? []) as EmailAccount[];
    if (activeList.length === 0) {
      return NextResponse.json(
        { error: "No active accounts in this batch." },
        { status: 400 }
      );
    }

    if (body.action === "set_total") {
      const targetTotal = Math.max(0, Math.floor(Number(body.total) || 0));
      let remaining = targetTotal;
      const updatedAccounts: EmailAccount[] = [];
      const currentTotal = activeList.reduce(
        (s, a) => s + (a.last_sent_date === today ? a.sent_today : 0),
        0
      );

      for (let i = 0; i < activeList.length; i++) {
        const acc = activeList[i];
        let assigned = 0;
        if (i === activeList.length - 1) {
          assigned = remaining;
        } else {
          assigned = Math.min(remaining, Math.max(0, acc.daily_cap));
          remaining -= assigned;
        }
        const { data: upd } = await supabase
          .from("email_accounts")
          .update({ sent_today: assigned, last_sent_date: today })
          .eq("id", acc.id)
          .select("*")
          .single();
        if (upd) updatedAccounts.push(upd as EmailAccount);
      }

      const delta = targetTotal - currentTotal;
      if (delta !== 0) {
        await supabase.from("email_health_logs").insert({
          user_id: user.id,
          email_account_id: activeList[0].id,
          event_type: delta > 0 ? "sent" : "decremented",
          delta,
          log_date: today,
          note: `Manual batch total set to ${targetTotal}`,
        });
      }

      let updatedBatch = batch;
      if (targetTotal > 0 && batch && !fuState.active) {
        const newCycle = {
          campaign_date: today,
          fu1_status: "pending" as const,
          fu2_status: "pending" as const,
        };
        const { data: bUpd } = await supabase
          .from("email_batches")
          .update({ description: serializeBatchCycle(batch.description, newCycle) })
          .eq("id", id)
          .select("*")
          .single();
        if (bUpd) updatedBatch = bUpd as EmailBatch;
      }

      return NextResponse.json({ updatedAccounts, updatedBatch });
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

      // Start a 7-day follow-up cycle if none is active
      let updatedBatch = batch;
      if (batch && !fuState.active) {
        const newCycle = {
          campaign_date: today,
          fu1_status: "pending" as const,
          fu2_status: "pending" as const,
        };
        const { data: bUpd } = await supabase
          .from("email_batches")
          .update({ description: serializeBatchCycle(batch.description, newCycle) })
          .eq("id", id)
          .select("*")
          .single();
        if (bUpd) updatedBatch = bUpd as EmailBatch;
      }

      return NextResponse.json({ updatedAccount: updated, updatedBatch });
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
