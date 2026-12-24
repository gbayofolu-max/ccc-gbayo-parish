import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server-auth";
import { supabaseAdmin } from "@/lib/supabase/server";

export async function POST() {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "Your invitation session is missing or expired. Please sign in again." },
      { status: 401 }
    );
  }

  const { data: member, error: lookupError } = await supabaseAdmin
    .from("prayer_team_members")
    .select("user_id,email,is_active,removed_at")
    .eq("user_id", user.id)
    .maybeSingle();

  if (lookupError) {
    console.error("Prayer team activation lookup failed:", lookupError.message);
    return NextResponse.json(
      { error: "Unable to verify your prayer team membership." },
      { status: 500 }
    );
  }

  if (!member) {
    return NextResponse.json(
      { error: "No prayer team invitation was found for this account. Please contact the parish administrator." },
      { status: 404 }
    );
  }

  // A removed membership is permanent; only an administrator can create a new invitation.
  if (member.removed_at) {
    return NextResponse.json(
      { error: "This prayer team membership has been removed. Please contact the parish administrator." },
      { status: 403 }
    );
  }

  if (
    !user.email_confirmed_at ||
    !user.email ||
    user.email.toLowerCase() !== member.email.toLowerCase()
  ) {
    return NextResponse.json(
      { error: "Please verify the invited email address before activating team access." },
      { status: 403 }
    );
  }

  // Idempotent: an already-active matching membership is not downgraded or duplicated.
  if (member.is_active) {
    return NextResponse.json({ success: true });
  }

  const { data: activatedMember, error: updateError } = await supabaseAdmin
    .from("prayer_team_members")
    .update({ is_active: true })
    .eq("user_id", user.id)
    .eq("is_active", false)
    .is("removed_at", null)
    .select("user_id")
    .maybeSingle();

  if (updateError) {
    console.error("Prayer team activation update failed:", updateError.message);
    return NextResponse.json(
      { error: "Your account was verified, but team access could not be activated. Please contact the parish administrator." },
      { status: 500 }
    );
  }

  if (!activatedMember) {
    return NextResponse.json(
      { error: "Membership could not be activated. Please contact the parish administrator." },
      { status: 409 }
    );
  }

  return NextResponse.json({ success: true });
}
