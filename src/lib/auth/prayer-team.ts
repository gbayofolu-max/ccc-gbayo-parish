import { createSupabaseServerClient } from "@/lib/supabase/server-auth";
import { supabaseAdmin } from "@/lib/supabase/server";

export async function requirePrayerTeamMember() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false as const, status: 401 as const, error: "Please sign in." };
  }

  const { data: member, error } = await supabaseAdmin
    .from("prayer_team_members")
    .select("user_id,full_name,email,is_active,removed_at")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("removed_at", null)
    .maybeSingle();

  if (error) {
    console.error("Prayer team access lookup failed:", error.message);
    return { ok: false as const, status: 500 as const, error: "Unable to verify team access." };
  }

  if (!member) {
    return { ok: false as const, status: 403 as const, error: "You are not an active prayer team member." };
  }

  return { ok: true as const, user, member };
}
