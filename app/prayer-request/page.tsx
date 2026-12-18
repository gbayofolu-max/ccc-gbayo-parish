"use client";

import { useState } from "react";

const categories = [
  "Healing", "Family", "Financial Breakthrough",
  "Spiritual Growth", "Deliverance", "Thanksgiving", "Other",
];

export default function PrayerRequestPage() {
  const [form, setForm] = useState({
    name: "", email: "", phone: "", category: "Other", request: "", website: "",
    follow_up_consent: false,
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  function update(field: string, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setSuccess(false);

    try {
      const response = await fetch("/api/prayer-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const result = await response.json();

      if (!response.ok) throw new Error(result.error || "Submission failed.");
      setSuccess(true);
      setMessage("Your prayer request has been received. May the Lord strengthen and uphold you.");
      setForm({ name: "", email: "", phone: "", category: "Other", request: "", website: "", follow_up_consent: false });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const fieldClass = "w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-navy outline-none transition focus:border-[#b8952e] focus:ring-2 focus:ring-[#d4af37]/20";

  return (
    <section className="min-h-[75vh] bg-gradient-to-b from-[#f8f7f2] to-white px-4 py-14">
      <div className="mx-auto max-w-3xl">
        <div className="mb-8 text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#a17b19]">CCC Gbayo Parish</p>
          <h1 className="mt-3 font-serif text-4xl font-bold text-[#0A1628]">We Would Love to Pray With You</h1>
          <p className="mx-auto mt-4 max-w-xl leading-7 text-gray-600">
            Whatever you are going through, you do not have to carry it alone.
            Share your prayer request with us. Our ministry team will treat it with care and confidentiality.
          </p>
        </div>

        <form onSubmit={submit} className="rounded-3xl border border-[#d4af37]/25 bg-white p-6 shadow-xl sm:p-9">
          <div className="mb-6 rounded-xl border border-[#d4af37]/20 bg-[#fbf8ed] p-4 text-sm leading-6 text-gray-700">
            Your request is private and will only be accessible to authorised parish administrators.
            You may submit anonymously.
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-semibold text-navy">
              Name <span className="font-normal text-gray-500">(optional)</span>
              <input className={`${fieldClass} mt-2 font-normal`} value={form.name} maxLength={120} onChange={(e) => update("name", e.target.value)} placeholder="Your name" />
            </label>
            <label className="text-sm font-semibold text-navy">
              Email <span className="font-normal text-gray-500">(optional)</span>
              <input type="email" className={`${fieldClass} mt-2 font-normal`} value={form.email} maxLength={254} onChange={(e) => update("email", e.target.value)} placeholder="you@example.com" />
            </label>
            <label className="text-sm font-semibold text-navy sm:col-span-2">
              Phone number <span className="font-normal text-gray-500">(optional)</span>
              <input type="tel" className={`${fieldClass} mt-2 font-normal`} value={form.phone} maxLength={40} onChange={(e) => update("phone", e.target.value)} placeholder="Phone number" />
            </label>
            <label className="flex items-start gap-3 text-sm font-normal leading-6 text-gray-700 sm:col-span-2">
              <input
                type="checkbox"
                checked={form.follow_up_consent}
                onChange={(e) => setForm((current) => ({ ...current, follow_up_consent: e.target.checked }))}
                className="mt-1 h-4 w-4 accent-[#b8952e]"
              />
              <span>
                I give CCC Gbayo Parish permission to contact me using the email address or phone number I provided, if follow-up is needed. This is optional and I can still submit my request without agreeing.
              </span>
            </label>
            <label className="text-sm font-semibold text-navy sm:col-span-2">
              Prayer request category
              <select className={`${fieldClass} mt-2 font-normal`} value={form.category} onChange={(e) => update("category", e.target.value)}>
                {categories.map((category) => <option key={category}>{category}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold text-navy sm:col-span-2">
              How can we pray with you? *
              <textarea required minLength={5} maxLength={3000} rows={7} className={`${fieldClass} mt-2 resize-y font-normal`} value={form.request} onChange={(e) => update("request", e.target.value)} placeholder="Share only what you feel comfortable sharing..." />
              <span className="mt-1 block text-right text-xs font-normal text-gray-500">{form.request.length}/3000</span>
            </label>
          </div>

          <div className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden" aria-hidden="true">
            <label>Leave this field empty<input tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => update("website", e.target.value)} /></label>
          </div>

          {message && (
            <p role="status" className={`mt-5 rounded-xl p-4 text-sm ${success ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}`}>
              {message}
            </p>
          )}

          <button disabled={busy} className="mt-7 w-full rounded-xl bg-gradient-to-r from-[#0A1628] to-[#203b5c] px-6 py-4 font-semibold text-[#f5d778] shadow-lg transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60">
            {busy ? "Submitting..." : "Submit Prayer Request"}
          </button>
        </form>
        <p className="mt-6 text-center text-xs text-gray-500">“The effectual fervent prayer of a righteous man availeth much.” — James 5:16</p>
      </div>
    </section>
  );
}
