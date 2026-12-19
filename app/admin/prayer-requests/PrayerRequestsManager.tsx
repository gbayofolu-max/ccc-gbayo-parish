"use client";

import { useCallback, useEffect, useState } from "react";

type OutcomeReport = {
  id: string;
  prayer_request_id: string;
  reported_by: string;
  outcome_status: string;
  outcome_description: string;
  confirmation_source: string;
  confirmed_by: string | null;
  confirmed_at: string | null;
  created_at: string;
  reporter_name: string;
  confirmer_name: string | null;
  prayer_request: {
    id: string;
    name: string | null;
    category: string;
    request: string;
    status: string;
    deleted_at: string | null;
  } | null;
};

type PrayerRequest = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  category: string;
  request: string;
  status: string;
  admin_notes: string | null;
  follow_up_consent: boolean;
  created_at: string;
};

const statuses = ["received", "praying", "answered", "archived"];

export default function PrayerRequestsManager() {
  const [items, setItems] = useState<PrayerRequest[]>([]);
  const [outcomes, setOutcomes] = useState<OutcomeReport[]>([]);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState<string | null>(null);
  const [view, setView] = useState<"active" | "archived">("active");
  const visibleItems = items.filter((item) =>
    view === "archived" ? item.status === "archived" : item.status !== "archived"
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [response, outcomesResponse] = await Promise.all([
        fetch("/api/admin/prayer-requests", { cache: "no-store" }),
        fetch("/api/admin/prayer-outcomes", { cache: "no-store" }),
      ]);
      const [data, outcomesData] = await Promise.all([
        response.json(),
        outcomesResponse.json(),
      ]);
      if (!response.ok) throw new Error(data.error || "Unable to load requests.");
      if (!outcomesResponse.ok) throw new Error(outcomesData.error || "Unable to load outcome reports.");
      setItems(data.requests ?? []);
      setOutcomes(outcomesData.outcomes ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function save(item: PrayerRequest) {
    setSaving(item.id);
    setError("");
    try {
      const response = await fetch("/api/admin/prayer-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, status: item.status, admin_notes: item.admin_notes ?? "" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save changes.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save changes.");
    } finally {
      setSaving(null);
    }
  }

  async function setArchiveStatus(item: PrayerRequest, status: "archived" | "received") {
    setSaving(item.id);
    setError("");
    try {
      const response = await fetch("/api/admin/prayer-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, status }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update archive status.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update archive status.");
    } finally {
      setSaving(null);
    }
  }

  async function confirmOutcome(item: OutcomeReport) {
    setConfirming(item.id);
    setError("");
    try {
      const response = await fetch("/api/admin/prayer-outcomes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to confirm outcome.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to confirm outcome.");
    } finally {
      setConfirming(null);
    }
  }

  function change(id: string, field: "status" | "admin_notes", value: string) {
    setItems((current) => current.map((item) => item.id === id ? { ...item, [field]: value } : item));
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setView("active")}
            aria-pressed={view === "active"}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${view === "active" ? "bg-navy text-white" : "border border-slate-300 text-navy hover:bg-slate-100"}`}
          >
            Active ({items.filter((item) => item.status !== "archived").length})
          </button>
          <button
            onClick={() => setView("archived")}
            aria-pressed={view === "archived"}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${view === "archived" ? "bg-navy text-white" : "border border-slate-300 text-navy hover:bg-slate-100"}`}
          >
            Archived ({items.filter((item) => item.status === "archived").length})
          </button>
        </div>
        <button onClick={() => void load()} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-navy hover:bg-slate-100">Refresh</button>
      </div>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-navy">Prayer outcome reports</h2>
            <p className="mt-1 text-sm text-slate-600">
              Review reports submitted by the prayer team. Only an administrator can verify an answered report.
            </p>
          </div>
          <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-700">
            {outcomes.filter((item) => !item.confirmed_at).length} awaiting review
          </span>
        </div>

        {outcomes.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-slate-500">
            No outcome reports have been submitted yet.
          </p>
        ) : outcomes.map((outcome) => (
          <article key={outcome.id} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-navy">
                  {outcome.prayer_request?.name || "Anonymous requester"}
                  <span className="font-normal text-slate-500"> · {outcome.prayer_request?.category || "Prayer request"}</span>
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Reported by {outcome.reporter_name} · {new Date(outcome.created_at).toLocaleString()}
                </p>
              </div>
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold capitalize text-amber-800">
                {outcome.outcome_status.replaceAll("_", " ")}
              </span>
            </div>

            <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-800">
              {outcome.outcome_description}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Information source: {outcome.confirmation_source.replaceAll("_", " ")}
            </p>

            {outcome.prayer_request && (
              <details className="mt-3 rounded-lg bg-slate-50 p-3">
                <summary className="cursor-pointer text-sm font-semibold text-navy">
                  View associated prayer request
                </summary>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                  {outcome.prayer_request.request}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Current request status: {outcome.prayer_request.status}
                </p>
              </details>
            )}

            {outcome.confirmed_at ? (
              <p className="mt-3 rounded-lg bg-green-50 p-3 text-sm text-green-800">
                Confirmed by {outcome.confirmer_name || "Administrator"} on {new Date(outcome.confirmed_at).toLocaleString()}.
              </p>
            ) : outcome.outcome_status === "reported_answered" ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-amber-700">
                  Awaiting administrator verification. The request is not yet marked answered.
                </p>
                <button
                  disabled={confirming === outcome.id || !outcome.prayer_request || Boolean(outcome.prayer_request.deleted_at)}
                  onClick={() => {
                    if (window.confirm("Confirm that this reported prayer outcome has been verified?")) {
                      void confirmOutcome(outcome);
                    }
                  }}
                  className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy-mid disabled:opacity-50"
                >
                  {confirming === outcome.id ? "Confirming..." : "Confirm answered report"}
                </button>
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-500">
                This report does not indicate an answered prayer and cannot be confirmed as answered.
              </p>
            )}
          </article>
        ))}
      </section>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {loading ? <p className="py-10 text-center text-slate-500">Loading private prayer requests...</p>
        : visibleItems.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">{view === "archived" ? "No archived prayer requests." : "No active prayer requests."}</div>
        : visibleItems.map((item) => (
          <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-navy">{item.name || "Anonymous"}</p>
                <p className="mt-1 text-xs text-slate-500">{new Date(item.created_at).toLocaleString()} · {item.category}</p>
                {(item.email || item.phone) && <p className="mt-2 text-sm text-slate-600">{[item.email, item.phone].filter(Boolean).join(" · ")}</p>}
                <p className="mt-1 text-xs font-medium text-slate-500">
                  Follow-up permission: {item.follow_up_consent ? "Granted" : "Not granted"}
                </p>
              </div>
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold capitalize text-amber-800">{item.status}</span>
            </div>
            <p className="my-5 whitespace-pre-wrap leading-7 text-slate-800">{item.request}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-semibold text-slate-700">
                Status
                <select value={item.status} onChange={(e) => change(item.id, "status", e.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-3 font-normal">
                  {statuses.map((status) => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
                Private ministry notes (admin only)
                <textarea rows={3} maxLength={5000} value={item.admin_notes ?? ""} onChange={(e) => change(item.id, "admin_notes", e.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 p-3 font-normal" placeholder="Internal follow-up or ministry notes..." />
              </label>
            </div>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              {item.status === "archived" ? (
                <button
                  disabled={saving === item.id}
                  onClick={() => {
                    if (window.confirm("Restore this request to Received status?")) {
                      void setArchiveStatus(item, "received");
                    }
                  }}
                  className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-navy hover:bg-slate-100 disabled:opacity-60"
                >
                  {saving === item.id ? "Restoring..." : "Restore request"}
                </button>
              ) : (
                <button
                  disabled={saving === item.id}
                  onClick={() => {
                    if (window.confirm("Archive this prayer request? You can restore it later.")) {
                      void setArchiveStatus(item, "archived");
                    }
                  }}
                  className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-navy hover:bg-slate-100 disabled:opacity-60"
                >
                  {saving === item.id ? "Archiving..." : "Archive request"}
                </button>
              )}
              <button disabled={saving === item.id} onClick={() => void save(item)} className="rounded-lg bg-navy px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy-mid disabled:opacity-60">
                {saving === item.id ? "Saving..." : "Save changes"}
              </button>
            </div>
          </article>
        ))}
    </div>
  );
}
