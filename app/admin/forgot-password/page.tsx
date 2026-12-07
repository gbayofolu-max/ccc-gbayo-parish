"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    setError("");
    setLoading(true);

    const supabase = createClient();

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(
      email,
      {
        redirectTo: `${window.location.origin}/admin/reset-password`,
      }
    );

    setLoading(false);

    if (resetError) {
      setError(resetError.message);
      return;
    }

    setMessage(
      "If an account exists for that email address, a password recovery link has been sent. Please check your inbox and spam folder."
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-navy px-6">
      <div className="w-full max-w-sm rounded-2xl border border-gold/20 bg-navy-mid p-8 shadow-xl">
        <h1 className="mb-2 text-center font-serif text-2xl font-bold text-gold">
          Reset Your Password
        </h1>
        <p className="mb-6 text-center text-sm text-white/60">
          Enter the email address associated with your account.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-white/60">
              Email Address
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              className="w-full rounded-lg border border-white/20 bg-navy px-3 py-2 text-white focus:border-gold focus:outline-none"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          {message && (
            <p role="status" className="text-sm text-green-400">
              {message}
            </p>
          )}

          {error && (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-gold px-4 py-2 font-semibold text-navy disabled:opacity-60"
          >
            {loading ? "Sending..." : "Send Recovery Link"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-white/60">
          Remember your password?{" "}
          <Link
            href="/admin/login"
            className="text-gold underline underline-offset-4 hover:text-white"
          >
            Back to Sign In
          </Link>
        </p>
      </div>
    </main>
  );
}
