import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/roles";
import { sendPrayerTeamInvitation } from "@/lib/email/resend";

export const dynamic = "force-dynamic";

export async function GET() {
  const access = await requireRole(["admin"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const { data, error } = await supabaseAdmin
    .from("prayer_team_members")
    .select("user_id,full_name,email,phone,is_active,created_at,removed_at")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Prayer team listing failed:", error.message);
    return NextResponse.json({ error: "Unable to load prayer team members." }, { status: 500 });
  }

  const members = [];

  for (const member of data ?? []) {
    const { data: authResult, error: authError } =
      await supabaseAdmin.auth.admin.getUserById(member.user_id);

    if (authError || !authResult.user) {
      console.error(
        "Prayer Team account-status lookup failed:",
        authError?.message ?? "Auth user not found"
      );
      return NextResponse.json(
        { error: "Unable to verify every member's account status. Please retry." },
        { status: 500 }
      );
    }

    const account = authResult.user;

    members.push({
      ...member,
      account_established: Boolean(
        account.email_confirmed_at ||
        account.confirmed_at ||
        account.last_sign_in_at
      ),
    });
  }

  return NextResponse.json({ members });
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
      .select("user_id,is_active,removed_at")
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

    // Removed memberships are retained for history and must not be silently reused.
    if (existing?.removed_at) {
      return NextResponse.json({
        error: "This person has a removed Prayer Team record. A Super Admin must review it before a new invitation can be issued.",
      }, { status: 409 });
    }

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
      await supabaseAdmin.auth.admin.generateLink({
        type: "invite",
        email,
        options: {
          redirectTo,
          data: { full_name: fullName },
        },
      });

    if (inviteError || !invitation.user || !invitation.properties?.action_link) {
      console.error("Prayer team invitation generation failed:", inviteError?.message);
      return NextResponse.json({
        error: "Supabase could not generate the invitation link.",
      }, { status: 502 });
    }

    const delivery = await sendPrayerTeamInvitation({
      email,
      fullName,
      actionLink: invitation.properties.action_link,
    });

    if (!delivery.ok) {
      return NextResponse.json({
        error: delivery.error,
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

export async function PATCH(request: Request) {
  const access = await requireRole(["admin"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  try {
    const body = await request.json();
    const userId = typeof body.user_id === "string" ? body.user_id : "";
    const action = body.action;

    if (!userId || !["suspend", "reactivate", "remove", "resend"].includes(action)) {
      return NextResponse.json({ error: "A valid member and action are required." }, { status: 400 });
    }

    const { data: member, error: memberError } = await supabaseAdmin
      .from("prayer_team_members")
      .select("user_id,full_name,email,is_active,removed_at")
      .eq("user_id", userId)
      .maybeSingle();

    if (memberError) {
      console.error("Prayer Team member lookup failed:", memberError.message);
      return NextResponse.json({ error: "Unable to verify this member." }, { status: 500 });
    }
    if (!member) {
      return NextResponse.json({ error: "Prayer Team member not found." }, { status: 404 });
    }
    if (member.removed_at) {
      return NextResponse.json({ error: "This membership has already been removed." }, { status: 409 });
    }

    if (action === "suspend") {
      if (!member.is_active) {
        return NextResponse.json({ error: "This member is already inactive." }, { status: 409 });
      }

      const { error } = await supabaseAdmin
        .from("prayer_team_members")
        .update({ is_active: false })
        .eq("user_id", userId)
        .is("removed_at", null);

      if (error) {
        console.error("Prayer Team suspension failed:", error.message);
        return NextResponse.json({ error: "Unable to suspend this member." }, { status: 500 });
      }

      return NextResponse.json({ success: true, message: `${member.full_name} has been suspended.` });
    }

    if (action === "reactivate") {
      if (member.is_active) {
        return NextResponse.json({ error: "This member is already active." }, { status: 409 });
      }

      const { data: authResult, error: authError } =
        await supabaseAdmin.auth.admin.getUserById(userId);

      if (authError || !authResult.user) {
        return NextResponse.json({ error: "Unable to verify this member's sign-in account." }, { status: 500 });
      }

      const account = authResult.user;
      if (!(account.email_confirmed_at || account.confirmed_at || account.last_sign_in_at)) {
        return NextResponse.json({
          error: "This account has not completed its invitation. Use Resend Invitation instead.",
        }, { status: 409 });
      }

      const { error } = await supabaseAdmin
        .from("prayer_team_members")
        .update({ is_active: true })
        .eq("user_id", userId)
        .is("removed_at", null);

      if (error) {
        console.error("Prayer Team reactivation failed:", error.message);
        return NextResponse.json({ error: "Unable to reactivate this member." }, { status: 500 });
      }

      return NextResponse.json({ success: true, message: `${member.full_name} has been reactivated.` });
    }

    if (action === "resend") {
      if (member.is_active) {
        return NextResponse.json({ error: "This member is already active; a new invitation is not needed." }, { status: 409 });
      }

      const { data: authResult, error: authError } =
        await supabaseAdmin.auth.admin.getUserById(userId);

      if (authError || !authResult.user) {
        return NextResponse.json({ error: "The sign-in account could not be found." }, { status: 404 });
      }

      const account = authResult.user;
      if (account.email_confirmed_at || account.confirmed_at || account.last_sign_in_at) {
        return NextResponse.json({
          error: "This account has already been established. Use Reactivate for a suspended member.",
        }, { status: 409 });
      }

      const redirectTo = "https://www.cccgbayoparish.org/prayer-team/activate";

      const { data: invitation, error: inviteError } =
        await supabaseAdmin.auth.admin.generateLink({
          type: "invite",
          email: member.email,
          options: { redirectTo },
        });

      if (inviteError || !invitation.user || !invitation.properties?.action_link) {
        console.error("Prayer Team invitation generation failed:", inviteError?.message);
        return NextResponse.json({
          error: "Unable to generate a fresh invitation link.",
        }, { status: 502 });
      }

      const delivery = await sendPrayerTeamInvitation({
        email: member.email,
        fullName: member.full_name,
        actionLink: invitation.properties.action_link,
      });

      if (!delivery.ok) {
        return NextResponse.json({ error: delivery.error }, { status: 502 });
      }

      return NextResponse.json({
        success: true,
        message: `A fresh invitation email has been sent to ${member.email}.`,
      });
    }

    if (action === "remove") {
      // End active assignments first. Their rows and member references remain intact.
      const now = new Date().toISOString();
      const { error: assignmentError } = await supabaseAdmin
        .from("prayer_request_assignments")
        .update({ ended_at: now })
        .eq("assigned_to", userId)
        .eq("assignment_status", "active")
        .is("ended_at", null);

      if (assignmentError) {
        console.error("Prayer Team assignment closure failed:", assignmentError.message);
        return NextResponse.json({
          error: "Unable to close this member's active assignments. Membership has not been removed.",
        }, { status: 500 });
      }

      const { error } = await supabaseAdmin
        .from("prayer_team_members")
        .update({
          is_active: false,
          removed_at: now,
          removed_by: access.user.id,
        })
        .eq("user_id", userId)
        .is("removed_at", null);

      if (error) {
        console.error("Prayer Team removal failed:", error.message);
        return NextResponse.json({
          error: "Assignments were closed, but the membership could not be removed. Please retry or contact support.",
        }, { status: 500 });
      }

      return NextResponse.json({
        success: true,
        message: `${member.full_name} has been removed from the Prayer Team. Historical records have been preserved.`,
      });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (error) {
    console.error("Prayer Team member action failed:", error);
    return NextResponse.json({ error: "Unable to complete this member action." }, { status: 400 });
  }
}
