import "server-only";

import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";

export type BearerAppRole = "admin" | "operator";

type BearerRoleResult =
  | { ok: true; userId: string; role: BearerAppRole }
  | { ok: false; status: 401 | 403 | 500; error: string };

export async function requireBearerRole(
  request: NextRequest,
  allowed: BearerAppRole[]
): Promise<BearerRoleResult> {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  const token = match?.[1]?.trim();

  if (!token) {
    return { ok: false, status: 401, error: "Sign in first." };
  }

  const { data, error: authError } = await supabaseAdmin.auth.getUser(token);

  if (authError || !data.user) {
    return { ok: false, status: 401, error: "Your session is invalid or expired." };
  }

  const { data: row, error: roleError } = await supabaseAdmin
    .from("admin_users")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();

  if (roleError) {
    console.error("Bearer role lookup failed:", roleError);
    return { ok: false, status: 500, error: "Unable to verify access." };
  }

  const role =
    row?.role === "admin" || row?.role === "operator"
      ? (row.role as BearerAppRole)
      : null;

  if (!role || !allowed.includes(role)) {
    return { ok: false, status: 403, error: "Your account does not have access to this feature." };
  }

  return { ok: true, userId: data.user.id, role };
}
