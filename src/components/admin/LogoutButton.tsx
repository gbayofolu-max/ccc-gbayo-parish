"use client";

import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LogoutButton({ returnTo = "/admin/login" }: { returnTo?: string }) {
  const router = useRouter();

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push(returnTo);
    router.refresh();
  }

  return (
    <button
      onClick={handleLogout}
      className="rounded-lg border border-navy/20 px-4 py-2 text-sm font-semibold text-navy hover:bg-navy/5"
    >
      Sign Out
    </button>
  );
}
