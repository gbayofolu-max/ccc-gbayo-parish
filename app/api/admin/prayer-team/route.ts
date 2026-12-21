import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/roles";

export const dynamic = "force-dynamic";

export async function GET() {
  const access = await requireRole(["admin"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const { data, error } = await supabaseAdmin
    .from("prayer_team_members")
    .select("user_id,full_name,email,phone,is_active,created_at")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Prayer team listing failed:", error.message);
    return NextResponse.json({ error: "Unable to load prayer team members." }, { status: 500 });
  }

  return NextResponse.json({ members: data ?? [] });
}

export async function POST(request: Request) {
  const access = await requireRole(["admin"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  try {
    const body = await request.json();
    const fullName = typeof body.full_name === "string" ? body.full_name.trim().slice(0, 120) : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim().slice(0, 40) : null;

    if (fullName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Enter a valid name and email address." }, { status: 400 });
    }

    const { data: existing, error: existingError } = await supabaseAdmin
      .from("prayer_team_members")
      .select("user_id,is_active")
      .ilike("email", email)
      .maybeSingle();

    if (existingError) {
      console.error("Prayer team duplicate check failed:", existingError.message);
      return NextResponse.json({ error: "Unable to verify this email address." }, { status: 500 });
    }

    if (existing) {
      return NextResponse.json({
        error: existing.is_active
          ? "This person is already an active prayer-team member."
          : "This person already has a prayer-team record. Ask an administrator to review it.",
      }, { status: 409 });
    }

    // Do not invite an email that already belongs to any Supabase account.
    // This protects existing administrators and operators from role overlap.
    // Search every page so existing parish accounts cannot be missed.
    let page = 1;
    const perPage = 1000;
    let existingAuthUser = null;

    while (true) {
      const { data: authUsers, error: authUsersError } =
        await supabaseAdmin.auth.admin.listUsers({ page, perPage });

      if (authUsersError) {
        console.error("Supabase account lookup failed:", authUsersError.message);
        return NextResponse.json({
          error: "Unable to verify whether this person already has an account.",
        }, { status: 500 });
      }

      existingAuthUser = authUsers.users.find(
        (user) => user.email?.toLowerCase() === email
      ) ?? null;

      if (existingAuthUser || authUsers.users.length < perPage) break;
      page += 1;
    }

    if (existingAuthUser) {
      return NextResponse.json({
        error: "This email already has a parish account. An administrator must review the existing account before adding prayer-team access.",
      }, { status: 409 });
    }

    const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
    const redirectTo = `${origin}/auth/callback?next=${encodeURIComponent("/prayer-team/activate")}`;

    const { data: invitation, error: inviteError } =
      await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
        redirectTo,
        data: { full_name: fullName },
      });

    if (inviteError || !invitation.user) {
      console.error("Prayer team invitation failed:", inviteError?.message);
      return NextResponse.json({
        error: inviteError?.message || "Supabase did not return an invited user.",
      }, { status: 502 });
    }

    const { error: memberError } = await supabaseAdmin
      .from("prayer_team_members")
      .insert({
        user_id: invitation.user.id,
        full_name: fullName,
        email,
        phone: phone || null,
        is_active: true,
        added_by: access.user.id,
      });

    if (memberError) {
      console.error("Prayer team membership creation failed:", memberError.message);
      return NextResponse.json({
        error: "The invitation was sent, but the team record could not be created. An administrator must resolve this before the invitee signs in.",
      }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: `Invitation sent to ${email}.` });
  } catch {
    return NextResponse.json({ error: "Invalid invitation request." }, { status: 400 });
  }
}
