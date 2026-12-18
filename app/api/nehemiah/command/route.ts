import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/roles";
import { planNehemiahCommand } from "@/ai/nehemiah/core";

export const dynamic = "force-dynamic";

const requestHistory = new Map<string, number[]>();

function rateLimited(userId: string): boolean {
  const now = Date.now();
  const recent = (requestHistory.get(userId) ?? []).filter(
    (time) => now - time < 60_000
  );

  if (recent.length >= 20) {
    requestHistory.set(userId, recent);
    return true;
  }

  recent.push(now);
  requestHistory.set(userId, recent);
  return false;
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireRole(["admin", "operator"]);

    if (!auth.ok) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    if (rateLimited(auth.user.id)) {
      return NextResponse.json(
        { error: "Too many requests. Please try again shortly." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const utterance =
      typeof body?.utterance === "string"
        ? body.utterance.trim().slice(0, 500)
        : "";

    if (!utterance) {
      return NextResponse.json(
        { error: "An instruction is required." },
        { status: 400 }
      );
    }

    const plan = await planNehemiahCommand(
      utterance,
      body?.context
    );

    return NextResponse.json({
      success: true,
      plan,
      executed: false,
    });
  } catch (error) {
    console.error("[NEHEMIAH COMMAND ERROR]", error);

    return NextResponse.json(
      { error: "Nehemiah could not process that instruction." },
      { status: 500 }
    );
  }
}
