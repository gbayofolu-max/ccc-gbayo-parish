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

    // Locate an existing Auth account without overlooking later pages.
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

    const accountAlreadyEstablished = Boolean(
      existingAuthUser?.email_confirmed_at ||
      existingAuthUser?.confirmed_at ||
      existingAuthUser?.last_sign_in_at
    );

    // An existing membership must belong to the same pending Auth account.
    if (existing) {
      if (!existingAuthUser || existing.user_id !== existingAuthUser.id) {
        return NextResponse.json({
          error: existing.is_active
            ? "This person already has an active prayer-team record."
            : "This person already has a prayer-team record. Ask an administrator to review it.",
        }, { status: 409 });
      }

      if (accountAlreadyEstablished) {
        return NextResponse.json({
          error: existing.is_active
            ? "This person is already an established prayer-team member."
            : "This account already exists. An administrator must review its prayer-team access.",
        }, { status: 409 });
      }
    } else if (existingAuthUser && accountAlreadyEstablished) {
      // Never attach an established parish account to the prayer team automatically.
      return NextResponse.json({
        error: "This email already belongs to an established parish account. An administrator must review it before adding prayer-team access.",
      }, { status: 409 });
    }

    const redirectTo = "https://www.cccgbayoparish.org/prayer-team/activate";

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

    // A retry reuses the existing membership; it must never insert a duplicate.
    if (!existing) {
      const { error: memberError } = await supabaseAdmin
        .from("prayer_team_members")
        .insert({
          user_id: invitation.user.id,
          full_name: fullName,
          email,
          phone: phone || null,
          is_active: false,
          added_by: access.user.id,
        });

      if (memberError) {
        console.error("Prayer team membership creation failed:", memberError.message);
        return NextResponse.json({
          error: "The invitation was sent, but the team record could not be created. An administrator must resolve this before the invitee signs in.",
        }, { status: 500 });
      }
    } else {
      const { error: resetError } = await supabaseAdmin
        .from("prayer_team_members")
        .update({ is_active: false })
        .eq("user_id", invitation.user.id);

      if (resetError) {
        console.error(
          "Prayer team pending membership reset failed:",
          resetError.message
        );
        return NextResponse.json({
          error:
            "The replacement invitation was sent, but the pending membership could not be secured. Please contact the administrator.",
        }, { status: 500 });
      }
    }

    return NextResponse.json({
      success: true,
      message: existing
        ? `A replacement invitation was requested for ${email}.`
        : `Invitation sent to ${email}.`,
    });
  } catch {
    return NextResponse.json({ error: "Invalid invitation request." }, { status: 400 });
  }
}
