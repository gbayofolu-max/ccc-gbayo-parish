"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function PrayerTeamActivatePage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function activate(event: React.FormEvent) {
    event.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("Use a password with at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setSaving(true);
    const supabase = createClient();

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      setSaving(false);
      setError("Your invitation session is missing or expired. Please open the latest invitation email again.");
      return;
    }

    const membershipResponse = await fetch("/api/prayer-team/assignments", {
      method: "GET",
      cache: "no-store",
    });

    if (!membershipResponse.ok) {
      setSaving(false);
      setError("This account is not an active prayer-team member. Please contact the parish administrator.");
      return;
    }

    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSaving(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    router.replace("/prayer-team");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-navy px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-gold/20 bg-navy-mid p-8 shadow-xl">
        <h1 className="font-serif text-2xl font-bold text-gold">Activate Prayer Ministry Account</h1>
        <p className="mt-2 text-sm text-white/70">Create your personal password to access your assigned prayer requests.</p>
        <form onSubmit={activate} className="mt-6 space-y-4">
          <label className="block text-sm text-white/80">
            New password
            <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-white/20 bg-navy p-3 text-white" />
          </label>
          <label className="block text-sm text-white/80">
            Confirm password
            <input type="password" required minLength={8} autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-white/20 bg-navy p-3 text-white" />
          </label>
          {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
          <button disabled={saving} className="w-full rounded-lg bg-gold px-4 py-3 font-semibold text-navy disabled:opacity-60">
            {saving ? "Activating..." : "Set password and continue"}
          </button>
        </form>
      </div>
    </main>
  );
}
