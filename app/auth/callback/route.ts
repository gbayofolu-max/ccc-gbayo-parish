import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server-auth";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");

  const supabase = await createSupabaseServerClient();

  let error: { message: string } | null = null;

  if (code) {
    const result = await supabase.auth.exchangeCodeForSession(code);
    error = result.error;
  } else if (tokenHash && type === "invite") {
    const result = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: "invite",
    });
    error = result.error;
  } else {
    return NextResponse.redirect(
      new URL("/prayer-team/activate?inviteError=1", request.url)
    );
  }

  if (error) {
    console.error("Authentication callback failed:", error.message);
    return NextResponse.redirect(
      new URL("/prayer-team/activate?inviteError=1", request.url)
    );
  }

  return NextResponse.redirect(
    new URL("/prayer-team/activate", request.url)
  );
}
