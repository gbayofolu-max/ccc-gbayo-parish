import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server-auth";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const requestedNext = request.nextUrl.searchParams.get("next");
  const next = requestedNext === "/prayer-team/activate"
    ? requestedNext
    : "/prayer-team/activate";

  if (!code) {
    return NextResponse.redirect(new URL("/admin/login?inviteError=1", request.url));
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    console.error("Authentication callback failed:", error.message);
    return NextResponse.redirect(new URL("/admin/login?inviteError=1", request.url));
  }

  return NextResponse.redirect(new URL(next, request.url));
}
