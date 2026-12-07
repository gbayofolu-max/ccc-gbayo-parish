"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();

  const [checking, setChecking] = useState(true);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const supabase = createClient();

    // Only a genuine Supabase password-recovery event may authorize
    // a password change. An ordinary signed-in session is not enough.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setHasRecoverySession(
        event === "PASSWORD_RECOVERY" && Boolean(session)
      );
      setChecking(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");

    if (!hasRecoverySession) {
      setError("Your recovery session is no longer valid. Please request a new link.");
      return;
    }

    if (password.length < 8) {
      setError("Your new password must contain at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setLoading(true);

    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({
      password,
    });

    setLoading(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setMessage("Your password has been updated successfully.");
    router.push("/admin");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-navy px-6">
      <div className="w-full max-w-sm rounded-2xl border border-gold/20 bg-navy-mid p-8 shadow-xl">
        <h1 className="mb-2 text-center font-serif text-2xl font-bold text-gold">
          Choose a New Password
        </h1>

        {checking ? (
          <p className="py-6 text-center text-sm text-white/60">
            Verifying your recovery link...
          </p>
        ) : !hasRecoverySession ? (
          <div className="space-y-4">
            <p className="text-center text-sm text-red-400">
              This recovery link is invalid, expired, or has already been used.
            </p>
            <Link
              href="/admin/forgot-password"
              className="block w-full rounded-lg bg-gold px-4 py-2 text-center font-semibold text-navy"
            >
              Request a New Recovery Link
            </Link>
          </div>
        ) : (
          <>
            <p className="mb-6 text-center text-sm text-white/60">
              Enter your new password below.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-white/60">
                  New Password
                </label>
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="w-full rounded-lg border border-white/20 bg-navy px-3 py-2 text-white focus:border-gold focus:outline-none"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-white/60">
                  Confirm New Password
                </label>
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="w-full rounded-lg border border-white/20 bg-navy px-3 py-2 text-white focus:border-gold focus:outline-none"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>

              <button
                type="button"
                onClick={() => setShowPassword((current) => !current)}
                className="text-xs font-semibold text-gold hover:text-white"
              >
                {showPassword ? "Hide passwords" : "Show passwords"}
              </button>

              {error && (
                <p role="alert" className="text-sm text-red-400">
                  {error}
                </p>
              )}

              {message && (
                <p role="status" className="text-sm text-green-400">
                  {message}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-gold px-4 py-2 font-semibold text-navy disabled:opacity-60"
              >
                {loading ? "Updating..." : "Update Password"}
              </button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
