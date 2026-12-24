import { NextRequest, NextResponse } from "next/server";
import { nehemiahPipeline } from "@/ai/pipelines/nehemiahPipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 16 * 1024;
const MAX_QUESTION_LENGTH = 4000;

export async function POST(request: NextRequest) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);

  if (
    !Number.isFinite(contentLength) ||
    contentLength < 0 ||
    contentLength > MAX_BODY_BYTES
  ) {
    return NextResponse.json(
      { success: false, error: "Request is too large." },
      { status: 413, headers: { "Cache-Control": "no-store" } }
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid request format." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    !("question" in body) ||
    typeof body.question !== "string"
  ) {
    return NextResponse.json(
      { success: false, error: "Please provide a valid question." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const question = body.question.trim();

  if (!question) {
    return NextResponse.json(
      { success: false, error: "Please enter a question." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (question.length > MAX_QUESTION_LENGTH) {
    return NextResponse.json(
      { success: false, error: "Your question is too long." },
      { status: 413, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const answer = await nehemiahPipeline({ question });

    if (typeof answer !== "string" || !answer.trim()) {
      throw new Error("Empty AI response");
    }

    return NextResponse.json(
      { success: true, answer },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    console.error("Nehemiah AI request failed.");

    return NextResponse.json(
      {
        success: false,
        error: "Nehemiah is temporarily unavailable. Please try again shortly.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
