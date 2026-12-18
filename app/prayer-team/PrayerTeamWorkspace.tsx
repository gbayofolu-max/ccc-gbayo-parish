"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Assignment = {
  assignment_id: string;
  assigned_at: string;
  due_at: string | null;
  assignment_notes: string | null;
  request: {
    id: string;
    name: string | null;
    email: string | null;
    phone: string | null;
    category: string;
    request: string;
    status: string;
    follow_up_consent: boolean;
    created_at: string;
  };
};

const activityTypes = [
  ["prayer", "Prayer offered"],
  ["phone_call", "Phone call"],
  ["message", "Message"],
  ["in_person", "In-person visit"],
  ["review", "Ministry review"],
  ["other", "Other"],
];

export default function PrayerTeamWorkspace() {
  const router = useRouter();
  const [items, setItems] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [saving, setSaving] = useState<string | null>(null);
  const [activity, setActivity] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [contactOutcome, setContactOutcome] = useState<Record<string, string>>({});
  const [nextDate, setNextDate] = useState<Record<string, string>>({});
  const [outcomeStatus, setOutcomeStatus] = useState<Record<string, string>>({});
  const [outcomeDescription, setOutcomeDescription] = useState<Record<string, string>>({});
  const [confirmationSource, setConfirmationSource] = useState<Record<string, string>>({});
  const [savingOutcome, setSavingOutcome] = useState<string | null>(null);


  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/prayer-team/assignments", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load assignments.");
      setItems(data.assignments ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load assignments.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function recordFollowup(item: Assignment) {
    const id = item.assignment_id;
    setSaving(id);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/prayer-team/followups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assignment_id: id,
          activity_type: activity[id] || "prayer",
          notes: notes[id] || "",
          contact_outcome: contactOutcome[id] || "",
          next_follow_up_at: nextDate[id] ? new Date(`${nextDate[id]}T12:00:00`).toISOString() : null,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to record follow-up.");

      setNotes((current) => ({ ...current, [id]: "" }));
      setContactOutcome((current) => ({ ...current, [id]: "" }));
      setNextDate((current) => ({ ...current, [id]: "" }));
      setSuccess("Follow-up activity recorded successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to record follow-up.");
    } finally {
      setSaving(null);
    }
  }

  async function recordOutcome(item: Assignment) {
    const id = item.assignment_id;
    setSavingOutcome(id);
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/prayer-team/outcomes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assignment_id: id,
          outcome_status: outcomeStatus[id] || "ongoing",
          outcome_description: (outcomeDescription[id] || "").trim(),
          confirmation_source: confirmationSource[id] || "requester",
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to submit outcome report.");
      setOutcomeDescription((current) => ({ ...current, [id]: "" }));
      setSuccess("Outcome report submitted. It is awaiting administrator review.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit outcome report.");
    } finally {
      setSavingOutcome(null);
    }
  }

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/admin/login");
    router.refresh();
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          {items.length} active assignment{items.length === 1 ? "" : "s"}
        </p>
        <div className="flex gap-2">
          <button onClick={() => void load()} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-navy hover:bg-white">
            Refresh
          </button>
          <button onClick={() => void signOut()} className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy-mid">
            Sign out
          </button>
        </div>
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {success && <p role="status" className="rounded-xl bg-green-50 p-4 text-sm text-green-800">{success}</p>}

      {loading ? (
        <p className="py-10 text-center text-slate-500">Loading your assigned prayer requests...</p>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <h2 className="font-semibold text-navy">No active assignments yet</h2>
          <p className="mt-2 text-sm text-slate-500">When an administrator assigns a prayer request to you, it will appear here.</p>
        </div>
      ) : items.map((item) => {
        const id = item.assignment_id;
        const request = item.request;
        const directFollowupAllowed = request.follow_up_consent;

        return (
          <article key={id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold text-navy">{request.name || "Anonymous requester"}</h2>
                <p className="mt-1 text-xs text-slate-500">
                  {request.category} · Received {new Date(request.created_at).toLocaleDateString()}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Assigned {new Date(item.assigned_at).toLocaleDateString()}
                  {item.due_at ? ` · Follow-up due ${new Date(item.due_at).toLocaleDateString()}` : ""}
                </p>
              </div>
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold capitalize text-amber-800">
                {request.status}
              </span>
            </div>

            <p className="my-5 whitespace-pre-wrap leading-7 text-slate-800">{request.request}</p>

            {directFollowupAllowed ? (
              <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                <p className="font-semibold">Follow-up permission granted</p>
                {request.email && <p className="mt-1">Email: {request.email}</p>}
                {request.phone && <p className="mt-1">Phone: {request.phone}</p>}
                {!request.email && !request.phone && <p className="mt-1">No contact details were supplied.</p>}
              </div>
            ) : (
              <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                The requester has not granted permission for direct contact. You may still record prayer and internal ministry activities.
              </p>
            )}

            {item.assignment_notes && (
              <div className="mt-4 rounded-lg border border-slate-200 p-3 text-sm text-slate-700">
                <p className="font-semibold">Assignment guidance</p>
                <p className="mt-1 whitespace-pre-wrap">{item.assignment_notes}</p>
              </div>
            )}

            <div className="mt-5 border-t border-slate-100 pt-5">
              <h3 className="font-semibold text-navy">Record ministry activity</h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-700">
                  Activity
                  <select
                    value={activity[id] || "prayer"}
                    onChange={(e) => setActivity((current) => ({ ...current, [id]: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3"
                  >
                    {activityTypes.map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Next follow-up date (optional)
                  <input
                    type="date"
                    value={nextDate[id] || ""}
                    onChange={(e) => setNextDate((current) => ({ ...current, [id]: e.target.value }))}
                    min={new Date().toISOString().slice(0, 10)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3"
                  />
                </label>
              </div>

              <label className="mt-3 block text-sm font-medium text-slate-700">
                Activity notes
                <textarea
                  rows={3}
                  maxLength={3000}
                  value={notes[id] || ""}
                  onChange={(e) => setNotes((current) => ({ ...current, [id]: e.target.value }))}
                  placeholder="Record the prayer or ministry activity..."
                  className="mt-1 w-full rounded-lg border border-slate-300 p-3 font-normal"
                />
              </label>

              <label className="mt-3 block text-sm font-medium text-slate-700">
                Contact outcome (optional)
                <input
                  value={contactOutcome[id] || ""}
                  onChange={(e) => setContactOutcome((current) => ({ ...current, [id]: e.target.value }))}
                  maxLength={500}
                  disabled={!directFollowupAllowed}
                  placeholder={directFollowupAllowed ? "e.g. Spoke with requester; agreed to follow up next week" : "Unavailable without contact permission"}
                  className="mt-1 w-full rounded-lg border border-slate-300 p-3 font-normal disabled:bg-slate-100"
                />
              </label>

              <div className="mt-4 flex justify-end">
                <button
                  disabled={saving === id || (notes[id] || "").trim().length < 2}
                  onClick={() => void recordFollowup(item)}
                  className="rounded-lg bg-navy px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy-mid disabled:opacity-50"
                >
                  {saving === id ? "Saving..." : "Save activity"}
                </button>
              </div>
            </div>
              <div className="mt-6 border-t border-slate-100 pt-5">
                <h3 className="font-semibold text-navy">Report prayer outcome</h3>
                <p className="mt-1 text-sm text-slate-600">
                  Record what has been reported or observed. An administrator must review and verify an answered report.
                </p>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-medium text-slate-700">
                    Reported outcome
                    <select
                      value={outcomeStatus[id] || "ongoing"}
                      onChange={(event) => setOutcomeStatus((current) => ({ ...current, [id]: event.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                    >
                      <option value="reported_answered">Reported as answered</option>
                      <option value="ongoing">Prayer is ongoing</option>
                      <option value="not_yet_answered">Not yet answered</option>
                    </select>
                  </label>
                  <label className="block text-sm font-medium text-slate-700">
                    Source of information
                    <select
                      value={confirmationSource[id] || "requester"}
                      onChange={(event) => setConfirmationSource((current) => ({ ...current, [id]: event.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                    >
                      <option value="requester">Requester</option>
                      <option value="assigned_member">Assigned prayer-team member</option>
                      <option value="administrator">Administrator</option>
                      <option value="other">Other source</option>
                    </select>
                  </label>
                </div>
                <label className="mt-4 block text-sm font-medium text-slate-700">
                  Outcome details
                  <textarea
                    rows={3}
                    maxLength={3000}
                    value={outcomeDescription[id] || ""}
                    onChange={(event) => setOutcomeDescription((current) => ({ ...current, [id]: event.target.value }))}
                    placeholder="Describe what was reported. Avoid assumptions or unverified conclusions."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </label>
                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-slate-500">Submitting this report does not mark the request as answered.</p>
                  <button
                    disabled={savingOutcome === id || (outcomeDescription[id] || "").trim().length < 5}
                    onClick={() => void recordOutcome(item)}
                    className="rounded-lg bg-navy px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy-mid disabled:opacity-50"
                  >
                    {savingOutcome === id ? "Submitting..." : "Submit outcome report"}
                  </button>
                </div>
              </div>
          </article>
        );
      })}
    </section>
  );
}
