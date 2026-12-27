import { redirect } from "next/navigation";
import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server-auth";
import { supabaseAdmin } from "@/lib/supabase/server";
import LogoutButton from "@/components/admin/LogoutButton";

const cardClass =
  "rounded-2xl border border-gray-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md";

const comingSoonClass =
  "rounded-2xl border border-dashed border-gray-300 bg-gray-50 p-6";

export default async function AdminDashboardPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/admin/login");
  }

  const { data: adminRow } = await supabaseAdmin
    .from("admin_users")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const role = adminRow?.role ?? "unknown";

  if (role === "preacher") {
    redirect("/preacher");
  }

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="font-serif text-3xl font-bold text-navy">
              Admin Dashboard
            </h1>
            <p className="text-sm text-navy-light/70">
              Signed in as {user.email} &middot; role: {role}
            </p>
          </div>
          <LogoutButton />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* A */}
          <Link href="/admin/announcements" className={cardClass}>
            <h2 className="font-serif text-lg font-bold text-navy">
              Announcements
            </h2>
            <p className="mt-1 text-sm text-navy-light/70">
              Publish and manage parish announcements and important notices.
            </p>
            <p className="mt-3 text-xs font-semibold text-dark-gold">
              Manage announcements →
            </p>
          </Link>

          {/* C */}
          <Link href="/admin/settings" className={cardClass}>
            <h2 className="font-serif text-lg font-bold text-navy">
              Church Settings
            </h2>
            <p className="mt-1 text-sm text-navy-light/70">
              Manage church details, admin and operator access, and database
              health.
            </p>
          </Link>

          {/* E */}
          <Link href="/admin/events" className={cardClass}>
            <h2 className="font-serif text-lg font-bold text-navy">
              Events &amp; Schedule
            </h2>
            <p className="mt-1 text-sm text-navy-light/70">
              Create and update parish events and the weekly service schedule.
            </p>
          </Link>

          {/* H */}
          <Link href="/admin/hymns" className={cardClass}>
            <h2 className="font-serif text-lg font-bold text-navy">
              Hymn Editor
            </h2>
            <p className="mt-1 text-sm text-navy-light/70">
              Correct Yoruba and English hymn text without changing the hymn
              number.
            </p>
          </Link>

          {/* L */}
          <div className={comingSoonClass}>
            <h2 className="font-serif text-lg font-bold text-navy">
              Live Stream
            </h2>
            <p className="mt-1 text-sm text-navy-light/70">
              Manage live worship settings, video player options, and
              offline messages.
            </p>
            <p className="mt-3 text-xs font-semibold text-dark-gold">
              Coming soon
            </p>
          </div>

          {/* P */}
          <Link href="/presentation/control" className={cardClass}>
            <h2 className="font-serif text-lg font-bold text-navy">
              Presentation Control
            </h2>
            <p className="mt-1 text-sm text-navy-light/70">
              Control what appears on the projector — hymns, scripture, and
              announcements.
            </p>
          </Link>

          {/* R */}
          <div className={comingSoonClass}>
            <h2 className="font-serif text-lg font-bold text-navy">
              Resources
            </h2>
            <p className="mt-1 text-sm text-navy-light/70">
              Manage parish documents and approve or decline download
              requests.
            </p>
            <p className="mt-3 text-xs font-semibold text-dark-gold">
              Coming soon
            </p>
          </div>

          <Link href="/admin/sermon-decks" className={cardClass}>
            <h2 className="font-serif text-lg font-bold text-navy">
              Sermon Slide Assignments
            </h2>
            <p className="mt-1 text-sm text-navy-light/70">
              Assign sermon preparation to preachers and review deck status.
            </p>
          </Link>

          {/* Sermon Library */}
          <Link href="/admin/sermons" className={cardClass}>
            <h2 className="font-serif text-lg font-bold text-navy">
              Sermon Library
            </h2>
            <p className="mt-1 text-sm text-navy-light/70">
              Manage sermon records, publication, and media for the public
              parish library.
            </p>
          </Link>

          {/* S */}
          <Link href="/admin/sermons/new" className={cardClass}>
            <h2 className="font-serif text-lg font-bold text-navy">
              Sermon Automation
            </h2>
            <p className="mt-1 text-sm text-navy-light/70">
              Upload a sermon and let Nehemiah draft daily posts for review.
            </p>
          </Link>

          {/* Prayer Requests */}
          <Link href="/admin/prayer-requests" className={cardClass}>
            <h2 className="font-serif text-lg font-bold text-navy">Prayer Requests</h2>
            <p className="mt-1 text-sm text-navy-light/70">
              View confidential prayer requests, record ministry notes, and update follow-up status.
            </p>
          </Link>

          {/* Prayer Team */}
          <Link href="/admin/prayer-team" className={cardClass}>
            <h2 className="font-serif text-lg font-bold text-navy">
              Prayer Team Management
            </h2>
            <p className="mt-1 text-sm text-navy-light/70">
              Invite prayer ministers, assign requests, and monitor active assignments.
            </p>
          </Link>

          {/* V */}
          <Link href="/admin/visitors" className={cardClass}>
            <h2 className="font-serif text-lg font-bold text-navy">
              Visitor Report
            </h2>
            <p className="mt-1 text-sm text-navy-light/70">
              View website visitor activity: daily, weekly, and monthly.
            </p>
          </Link>
        </div>
      </div>
    </main>
  );
}
