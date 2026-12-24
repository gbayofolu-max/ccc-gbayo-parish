"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function PrayerTeamActivatePage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [verifying, setVerifying] = useState(true);
  const [inviteReady, setInviteReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function verifyInvitation() {
      const supabase = createClient();
      const params = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(
        window.location.hash.startsWith("#")
          ? window.location.hash.slice(1)
          : window.location.hash
      );

      if (params.get("inviteError") === "1") {
        if (!cancelled) {
          setError("This invitation could not be verified. Please ask the parish administrator to send a fresh invitation.");
          setVerifying(false);
        }
        return;
      }

      const hashError = hashParams.get("error_description");
      if (hashError) {
        if (!cancelled) {
          setError(hashError);
          setVerifying(false);
        }
        return;
      }

      // Supabase's invite verification may return the session in the URL fragment.
      const accessToken = hashParams.get("access_token");
      const refreshToken = hashParams.get("refresh_token");

      if (accessToken && refreshToken) {
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });

        if (sessionError) {
          if (!cancelled) {
            setError("The invitation link could not establish a session. Please ask for a new invitation.");
            setVerifying(false);
          }
          return;
        }

        // Remove tokens from the visible address bar after the session is stored.
        window.history.replaceState(
          null,
          "",
          window.location.pathname
        );
      } else {
        // Also support a token-hash link if Supabase redirects one directly here.
        const tokenHash = params.get("token_hash");
        const type = params.get("type");

        if (tokenHash && type === "invite") {
          const { error: verifyError } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: "invite",
          });

          if (verifyError) {
            if (!cancelled) {
              setError("The invitation link is invalid or has expired. Please ask for a new invitation.");
              setVerifying(false);
            }
            return;
          }

          window.history.replaceState(
            null,
            "",
            window.location.pathname
          );
        }
      }

      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      const user = session?.user;

      if (cancelled) return;

      if (sessionError || !user) {
        setError("Your invitation could not be verified or has expired. Please open the latest invitation email again, or ask the parish administrator for a new one.");
        setVerifying(false);
        return;
      }

      setInviteReady(true);
      setVerifying(false);
    }

    verifyInvitation().catch((cause: unknown) => {
      console.error("Prayer team invitation verification failed:", cause);
      if (!cancelled) {
        setError("We could not verify this invitation. Please try the latest invitation email again.");
        setVerifying(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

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

    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError || !session?.user) {
      setSaving(false);
      setError("Your invitation session is missing or expired. Please open the latest invitation email again.");
      return;
    }

    const { error: updateError } = await supabase.auth.updateUser({ password });

    if (updateError) {
      setSaving(false);
      setError(updateError.message);
      return;
    }

    // The server identifies the member from the authenticated session.
    const response = await fetch("/api/prayer-team/activate", {
      method: "POST",
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      setSaving(false);
      setError(
        result.error ||
          "Your password was saved, but your team access could not be activated. Please contact the parish administrator."
      );
      return;
    }

    router.replace("/prayer-team");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-navy px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-gold/20 bg-navy-mid p-8 shadow-xl">
        <h1 className="font-serif text-2xl font-bold text-gold">
          Activate Prayer Ministry Account
        </h1>
        <p className="mt-2 text-sm text-white/70">
          Create your personal password to access your assigned prayer requests.
        </p>

        {verifying && (
          <p className="mt-6 text-sm text-white/70">
            Verifying your invitation...
          </p>
        )}

        {error && (
          <p role="alert" className="mt-6 rounded-lg border border-red-400/30 bg-red-950/30 p-4 text-sm text-red-200">
            {error}
          </p>
        )}

        {inviteReady && (
          <form onSubmit={activate} className="mt-6 space-y-4">
            <label className="block text-sm text-white/80">
              New password
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-1 w-full rounded-lg border border-white/20 bg-navy p-3 text-white"
              />
            </label>

            <label className="block text-sm text-white/80">
              Confirm password
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                className="mt-1 w-full rounded-lg border border-white/20 bg-navy p-3 text-white"
              />
            </label>

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-gold px-4 py-3 font-semibold text-navy disabled:opacity-60"
            >
              {saving ? "Activating..." : "Set password and continue"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
