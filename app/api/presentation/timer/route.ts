import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/roles";

export const dynamic = "force-dynamic";

export async function GET() {
  const { data, error } = await supabaseAdmin
    .from("presentation_timer")
    .select("visible, minutes, elapsed, started_at")
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(req: NextRequest) {
  const access = await requireRole(["admin", "operator"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body ||
      typeof body.visible !== "boolean" ||
      !Number.isInteger(body.minutes) ||
      body.minutes < 1 || body.minutes > 240 ||
      !Number.isSafeInteger(body.elapsed) || body.elapsed < 0 ||
      !(body.started_at === null ||
        (Number.isSafeInteger(body.started_at) && body.started_at > 0))) {
    return NextResponse.json({ error: "Invalid timer state" }, { status: 400 });
  }

  const { error } = await supabaseAdmin
    .from("presentation_timer")
    .upsert({
      id: 1,
      visible: body.visible,
      minutes: body.minutes,
      elapsed: body.elapsed,
      started_at: body.started_at,
      updated_at: new Date().toISOString(),
    });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
