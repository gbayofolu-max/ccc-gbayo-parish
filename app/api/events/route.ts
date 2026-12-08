import { NextResponse } from "next/server";
import { getUpcomingEvents } from "@/lib/parish-data";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const events = await getUpcomingEvents();
    return NextResponse.json({ events });
  } catch (error) {
    console.error("PUBLIC EVENTS API ERROR:", error);

    return NextResponse.json(
      { error: "Could not load upcoming parish events." },
      { status: 500 }
    );
  }
}
