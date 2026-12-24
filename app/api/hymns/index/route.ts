import { NextRequest, NextResponse } from "next/server";
import { requireBearerRole } from "@/lib/auth/bearer-role";

// The hymn list the quick search box searches on the device itself, so typing costs nothing. Only a signed-in user can read it.
// Read once per device (kept for hours) and cached here for 10 minutes: one small read of the hymn rows, no writes, nothing new stored.

let cache: { hymns: [string, string, string][]; at: number } | null = null;


export async function GET(request: NextRequest) {
  try {
    const access = await requireBearerRole(request, ["admin", "operator"]);
    if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });

    if (!cache || Date.now() - cache.at > 10 * 60 * 1000) {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
      const res = await fetch(
        `${url}/rest/v1/documents?select=reference,yoruba:metadata->>yoruba,english:metadata->>english&category=eq.hymn&tenant_id=eq.gbayo&limit=2000`,
        { headers: { apikey: String(key), Authorization: `Bearer ${key}` }, cache: "no-store" }
      );
      if (!res.ok) return NextResponse.json({ error: "Could not read the hymns." }, { status: 502 });
      const rows = (await res.json()) as { reference?: string; yoruba?: string | null; english?: string | null }[];
      const hymns: [string, string, string][] = [];
      for (const row of Array.isArray(rows) ? rows : []) {
        const n = /(\d+)/.exec(row.reference ?? "")?.[1];
        if (n) hymns.push([n, row.yoruba ?? "", row.english ?? ""]);
      }
      cache = { hymns, at: Date.now() };
    }

    return NextResponse.json({ hymns: cache.hymns, at: cache.at }, { headers: { "Cache-Control": "private, max-age=600" } });
  } catch (error) {
    console.error("HYMN INDEX ERROR:", error);
    return NextResponse.json({ error: "Could not read the hymns." }, { status: 500 });
  }
}
