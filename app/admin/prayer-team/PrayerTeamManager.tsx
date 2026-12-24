"use client";

import { useCallback, useEffect, useState } from "react";
import PrayerNotifications from "../../prayer-team/PrayerNotifications";
import PrayerMinistryActivity from "./PrayerMinistryActivity";

type Member = {
  user_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  is_active: boolean;
  removed_at: string | null;
  account_established: boolean;
};

type PrayerRequest = {
  id: string;
  name: string | null;
  category: string;
  request: string;
  status: string;
  created_at: string;
};

type Assignment = {
  id: string;
  prayer_request_id: string;
  assigned_to: string;
  due_at: string | null;
  assigned_at: string;
  assignment_status: string;
  ended_at: string | null;
};

export default function PrayerTeamManager() {
  const [members, setMembers] = useState<Member[]>([]);
  const [requests, setRequests] = useState<PrayerRequest[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [selectedMember, setSelectedMember] = useState("");
  const [selectedRequest, setSelectedRequest] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [assignmentNotes, setAssignmentNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const responses = await Promise.all([
        fetch("/api/admin/prayer-team", { cache: "no-store" }),
        fetch("/api/admin/prayer-requests", { cache: "no-store" }),
        fetch("/api/admin/prayer-team/assignments", { cache: "no-store" }),
      ]);
      const data = await Promise.all(responses.map((response) => response.json()));
      const failed = responses.findIndex((response) => !response.ok);
      if (failed !== -1) throw new Error(data[failed].error || "Unable to load ministry records.");

      setMembers(data[0].members ?? []);
      setRequests(data[1].requests ?? []);
      setAssignments(data[2].assignments ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load ministry records.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function invite(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/prayer-team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name: fullName, email, phone }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Invitation failed.");
      setMessage(data.message || "Invitation sent.");
      setFullName("");
      setEmail("");
      setPhone("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invitation failed.");
    } finally {
      setSaving(false);
    }
  }

  async function updateMember(member: Member, action: "suspend" | "reactivate" | "remove" | "resend") {
    const descriptions = {
      suspend: `Suspend ${member.full_name}? They will lose Prayer Team access, but their records will remain.`,
      reactivate: `Reactivate ${member.full_name}'s Prayer Team access?`,
      remove: `Remove ${member.full_name} from the Prayer Team? Their historical records will be preserved and active assignments will be ended.`,
      resend: `Resend the Prayer Team invitation to ${member.email}?`,
    };

    if (!window.confirm(descriptions[action])) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/prayer-team", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: member.user_id, action }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update this member.");
      setMessage(data.message || "Member updated.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update this member.");
    } finally {
      setSaving(false);
    }
  }

  async function assign(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/prayer-team/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prayer_request_id: selectedRequest,
          assigned_to: selectedMember,
          due_at: dueDate ? new Date(`${dueDate}T12:00:00`).toISOString() : null,
          notes: assignmentNotes,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Assignment failed.");
      setMessage("Prayer request assigned successfully.");
      setSelectedRequest("");
      setDueDate("");
      setAssignmentNotes("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Assignment failed.");
    } finally {
      setSaving(false);
    }
  }

  const activeMembers = members.filter((member) => member.is_active && !member.removed_at);
  const assignedRequestIds = new Set(
    assignments
      .filter((item) => item.assignment_status === "active" && !item.ended_at)
      .map((item) => item.prayer_request_id)
  );

  function assignedMemberName(requestId: string) {
    const assignment = assignments.find((item) =>
      item.prayer_request_id === requestId &&
      item.assignment_status === "active" &&
      !item.ended_at
    );
    return activeMembers.find((member) => member.user_id === assignment?.assigned_to)?.full_name || "Unassigned";
  }

  return (
    <div className="space-y-8">
      <PrayerNotifications endpoint="/api/admin/prayer-notifications" />
      <PrayerMinistryActivity />
      {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="rounded-xl bg-green-50 p-4 text-sm text-green-800">{message}</p>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="font-serif text-xl font-bold text-navy">Invite a prayer-team member</h2>
        <p className="mt-1 text-sm text-slate-600">The person receives an invitation email and creates their own password.</p>
        <form onSubmit={invite} className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold text-slate-700">
            Full name
            <input required minLength={2} maxLength={120} value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-3 font-normal" />
          </label>
          <label className="text-sm font-semibold text-slate-700">
            Email address
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-3 font-normal" />
          </label>
          <label className="text-sm font-semibold text-slate-700">
            Phone (optional)
            <input value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} className="mt-1 w-full rounded-lg border border-slate-300 p-3 font-normal" />
          </label>
          <div className="flex items-end">
            <button disabled={saving} className="w-full rounded-lg bg-navy px-5 py-3 text-sm font-semibold text-white hover:bg-navy-mid disabled:opacity-50">
              {saving ? "Please wait..." : "Send invitation"}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="font-serif text-xl font-bold text-navy">Assign a prayer request</h2>
        <p className="mt-1 text-sm text-slate-600">Reassigning a request ends its previous active assignment.</p>
        <form onSubmit={assign} className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
            Prayer request
            <select required value={selectedRequest} onChange={(e) => setSelectedRequest(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 font-normal">
              <option value="">Choose a prayer request</option>
              {requests.map((request) => (
                <option key={request.id} value={request.id}>
                  {(request.name || "Anonymous") + " · " + request.category + " · " + request.request.slice(0, 75)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold text-slate-700">
            Assign to
            <select required value={selectedMember} onChange={(e) => setSelectedMember(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 font-normal">
              <option value="">Choose an active member</option>
              {activeMembers.map((member) => <option key={member.user_id} value={member.user_id}>{member.full_name}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold text-slate-700">
            Follow-up due date (optional)
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-3 font-normal" />
          </label>
          <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
            Assignment guidance (optional)
            <textarea rows={2} maxLength={2000} value={assignmentNotes} onChange={(e) => setAssignmentNotes(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-3 font-normal" />
          </label>
          <div className="sm:col-span-2">
            <button disabled={saving || !activeMembers.length || !requests.length} className="rounded-lg bg-[#98751d] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">
              {saving ? "Saving..." : "Assign request"}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-serif text-xl font-bold text-navy">Team members</h2>
          <button onClick={() => void load()} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-navy">Refresh</button>
        </div>
        {loading ? <p className="py-6 text-sm text-slate-500">Loading records...</p> : members.length === 0 ? (
          <p className="py-6 text-sm text-slate-500">No team members have been invited yet.</p>
        ) : (
          <div className="mt-4 divide-y divide-slate-100">
            {members.map((member) => (
              <div key={member.user_id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="min-w-0">
                  <p className="font-semibold text-navy">{member.full_name}</p>
                  <p className="text-sm text-slate-600">{member.email}{member.phone ? ` · ${member.phone}` : ""}</p>
                  <span className={`mt-1 inline-block text-xs font-semibold ${
                    member.removed_at ? "text-red-700" : member.is_active ? "text-green-700" : "text-amber-700"
                  }`}>
                    {member.removed_at
                      ? "Removed"
                      : member.is_active
                        ? "Active"
                        : member.account_established
                          ? "Suspended"
                          : "Invitation pending"}
                  </span>
                </div>
                {!member.removed_at && (
                  <div className="flex flex-wrap gap-2">
                    {member.is_active ? (
                      <button
                        disabled={saving}
                        onClick={() => void updateMember(member, "suspend")}
                        className="rounded-lg border border-amber-300 px-3 py-2 text-xs font-semibold text-amber-800 disabled:opacity-50"
                      >
                        Suspend
                      </button>
                    ) : member.account_established ? (
                      <button
                        disabled={saving}
                        onClick={() => void updateMember(member, "reactivate")}
                        className="rounded-lg border border-green-300 px-3 py-2 text-xs font-semibold text-green-800 disabled:opacity-50"
                      >
                        Reactivate
                      </button>
                    ) : (
                      <button
                        disabled={saving}
                        onClick={() => void updateMember(member, "resend")}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-navy disabled:opacity-50"
                      >
                        Resend invitation
                      </button>
                    )}
                    <button
                      disabled={saving}
                      onClick={() => void updateMember(member, "remove")}
                      className="rounded-lg border border-red-300 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-50"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="font-serif text-xl font-bold text-navy">Current assignments</h2>
        {loading ? <p className="py-6 text-sm text-slate-500">Loading assignments...</p> : (
          <div className="mt-4 space-y-3">
            {requests.map((request) => (
              <div key={request.id} className="rounded-lg border border-slate-100 p-3">
                <p className="font-semibold text-navy">{request.name || "Anonymous"} · {request.category}</p>
                <p className="mt-1 text-sm text-slate-600">{request.request.slice(0, 180)}{request.request.length > 180 ? "…" : ""}</p>
                <p className="mt-2 text-xs font-semibold text-[#98751d]">Currently assigned to: {assignedMemberName(request.id)}</p>
                <div className="mt-3 border-t border-slate-100 pt-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Assignment history</p>
                  {assignments.filter((item) => item.prayer_request_id === request.id).length === 0 ? (
                    <p className="mt-1 text-xs text-slate-500">No assignment history.</p>
                  ) : (
                    <ul className="mt-2 space-y-1">
                      {assignments.filter((item) => item.prayer_request_id === request.id).map((item) => {
                        const member = members.find((person) => person.user_id === item.assigned_to);
                        return (
                          <li key={item.id} className="text-xs text-slate-600">
                            {member?.full_name || "Former/unavailable member"} · {new Date(item.assigned_at).toLocaleDateString()} · {item.assignment_status}
                            {item.ended_at ? ` · Ended ${new Date(item.ended_at).toLocaleDateString()}` : ""}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            ))}
            {requests.length === 0 && <p className="text-sm text-slate-500">No active prayer requests.</p>}
          </div>
        )}
      </section>
    </div>
  );
}
