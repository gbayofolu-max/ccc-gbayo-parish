import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/roles";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // Only authorised administrators and operators may modify sermon posts.
  const access = await requireRole(["admin", "operator"]);

  if (!access.ok) {
    return NextResponse.json(
      { error: access.error },
      { status: access.status }
    );
  }

  const { id } = await params;

  // Sermon-post IDs must be positive integer identifiers.
  if (!/^[1-9]\d*$/.test(id)) {
    return NextResponse.json(
      { error: "Invalid sermon post ID." },
      { status: 400 }
    );
  }

  let body: Record<string, unknown>;

  try {
    const parsed = await req.json();

    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed)
    ) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = {};

  if (body.title !== undefined) {
    if (typeof body.title !== "string") {
      return NextResponse.json(
        { error: "Title must be text." },
        { status: 400 }
      );
    }

    updates.title = body.title;
  }

  if (body.body !== undefined) {
    if (typeof body.body !== "string") {
      return NextResponse.json(
        { error: "Post content must be text." },
        { status: 400 }
      );
    }

    updates.body = body.body;
  }

  if (body.action !== undefined) {
    if (
      body.action !== "approve" &&
      body.action !== "discard" &&
      body.action !== "revert_to_draft"
    ) {
      return NextResponse.json(
        { error: "Unsupported sermon post action." },
        { status: 400 }
      );
    }

    if (body.action === "approve") {
      updates.status = "approved";
      updates.approved_at = new Date().toISOString();
    } else if (body.action === "discard") {
      updates.status = "discarded";
    } else if (body.action === "revert_to_draft") {
      updates.status = "draft";
      updates.approved_at = null;
    }
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No valid changes were supplied." },
      { status: 400 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from("sermon_posts")
    .update(updates)
    .eq("id", id)
    .select()
    .maybeSingle();

  if (error) {
    console.error("Sermon post update failed:", error);

    return NextResponse.json(
      { error: "Unable to update sermon post." },
      { status: 500 }
    );
  }

  if (!data) {
    return NextResponse.json(
      { error: "Sermon post not found." },
      { status: 404 }
    );
  }

  return NextResponse.json(data);
}
