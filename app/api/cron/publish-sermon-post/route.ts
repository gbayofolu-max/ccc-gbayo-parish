import { NextRequest, NextResponse } from "next/server";
import { publishNextQueuedPost } from "@/ai/sermons/publishNext";

export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization");

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const result = await publishNextQueuedPost();
    return NextResponse.json(result);
  } catch (error) {
    console.error("Daily sermon publishing failed:", error);

    return NextResponse.json(
      { error: "Daily publishing failed. Check server logs." },
      { status: 500 }
    );
  }
}
