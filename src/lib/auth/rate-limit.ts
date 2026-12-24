import "server-only";

import { supabaseAdmin } from "@/lib/supabase/server";

export type StaffRateLimitEndpoint =
  | "voice_define"
  | "voice_intent"
  | "voice_quote"
  | "search_verses";

type RateLimitResult =
  | { ok: true }
  | { ok: false; status: 429 | 503; retryAfter: number };

export async function consumeStaffRateLimit(
  userId: string,
  endpoint: StaffRateLimitEndpoint
): Promise<RateLimitResult> {
  const { data, error } = await supabaseAdmin
    .rpc("consume_staff_rate_limit", {
      p_user_id: userId,
      p_endpoint: endpoint,
    });

  if (error || !Array.isArray(data) || !data[0]) {
    console.error("Staff rate-limit check failed:", error);
    return { ok: false, status: 503, retryAfter: 60 };
  }

  const result = data[0] as {
    allowed: boolean;
    retry_after_seconds: number;
  };

  if (result.allowed !== true) {
    return {
      ok: false,
      status: 429,
      retryAfter: Math.max(1, Number(result.retry_after_seconds) || 60),
    };
  }

  return { ok: true };
}
