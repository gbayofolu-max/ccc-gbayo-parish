"use client";

import { useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const requestedRedirect = searchParams?.get("redirectTo");
  const redirectTo =
    requestedRedirect?.startsWith("/") &&
    !requestedRedirect.startsWith("//")
      ? requestedRedirect
      : "/admin";

  const denied = searchParams?.get("denied") === "1";
  const inviteError = searchParams?.get("inviteError") === "1";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const supabase = createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    setLoading(false);

    if (signInError) {
      setError("Incorrect email or password.");
      return;
    }

    router.push(redirectTo);
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-navy px-6">
      <div className="w-full max-w-sm rounded-2xl border border-gold/20 bg-navy-mid p-8 shadow-xl">
        <h1 className="mb-1 text-center font-serif text-2xl font-bold text-gold">
          CCC Gbayo Parish
        </h1>
        <p className="mb-6 text-center text-sm text-white/60">
          {redirectTo === "/prayer-team" ? "Prayer Ministry Sign In" : "Admin Sign In"}
        </p>

        {denied && (
          <p className="mb-4 text-sm text-red-400">
            Your account does not have permission to access that area.
          </p>
        )}
        {inviteError && (
          <p className="mb-4 text-sm text-red-400" role="alert">
            Your invitation link is invalid or has expired. Please ask the parish administrator to send a new invitation.
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-white/60">
              Email
            </label>
            <input
              type="email"
              required
              autoComplete="username"
              className="w-full rounded-lg border border-white/20 bg-navy px-3 py-2 text-white placeholder:text-white/30 focus:border-gold focus:outline-none"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-white/60">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                className="w-full rounded-lg border border-white/20 bg-navy px-3 py-2 pr-20 text-white placeholder:text-white/30 focus:border-gold focus:outline-none"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPassword((current) => !current)}
                className="absolute inset-y-0 right-3 text-xs font-semibold text-gold hover:text-white"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            <div className="mt-2 text-right">
              <Link
                href="/admin/forgot-password"
                className="text-xs text-gold hover:text-white underline underline-offset-4"
              >
                Forgot password?
              </Link>
            </div>
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-gold px-4 py-2 font-semibold text-navy disabled:opacity-60"
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
