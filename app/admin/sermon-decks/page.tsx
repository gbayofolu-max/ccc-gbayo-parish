import { redirect } from "next/navigation";
import Link from "next/link";
import { requireRole } from "@/lib/auth/roles";
import { supabaseAdmin } from "@/lib/supabase/server";
import AssignmentForm from "./AssignmentForm";

export const dynamic = "force-dynamic";

export default async function SermonDeckAssignments() {
  const access = await requireRole(["admin"]);
  if (!access.ok) redirect("/admin/login");

  const [sermons, preachers, decks] = await Promise.all([
    supabaseAdmin.from("sermons").select("id,title").order("id", { ascending: false }),
    supabaseAdmin.from("admin_users").select("id,email").eq("role", "preacher"),
    supabaseAdmin.from("sermon_deck_workspaces")
      .select("sermon_id,assigned_to,review_status,revision"),
  ]);

  if (sermons.error || preachers.error || decks.error) {
    return <main className="p-8">Unable to load assignments. Please try again.</main>;
  }

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <Link href="/admin" className="text-sm text-navy">← Admin dashboard</Link>
        <h1 className="font-serif text-3xl font-bold text-navy">
          Sermon Slide Assignments
        </h1>
        <p className="text-sm text-navy-light">
          Assign sermon preparation to a preacher. Live projection remains
          under the service operator's control.
        </p>
        <AssignmentForm
          sermons={sermons.data ?? []}
          preachers={preachers.data ?? []}
          decks={decks.data ?? []}
        />
      </div>
    </main>
  );
}
