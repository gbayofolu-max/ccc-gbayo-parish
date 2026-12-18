import { redirect } from "next/navigation";
import Link from "next/link";
import { requirePrayerTeamMember } from "@/lib/auth/prayer-team";
import PrayerTeamWorkspace from "./PrayerTeamWorkspace";

export const dynamic = "force-dynamic";

export default async function PrayerTeamPage() {
  const access = await requirePrayerTeamMember();

  if (!access.ok) {
    if (access.status === 401) {
      redirect("/admin/login?redirectTo=%2Fprayer-team");
    }
    if (access.status === 403) {
      redirect("/admin/login?denied=1");
    }
    throw new Error("Prayer team access could not be verified.");
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-[#98751d]">CCC Gbayo Parish</p>
            <h1 className="mt-1 font-serif text-3xl font-bold text-navy">Prayer Ministry Workspace</h1>
            <p className="mt-2 text-sm text-slate-600">Welcome, {access.member.full_name}.</p>
          </div>
          <Link href="/admin/login" className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-navy hover:bg-white">
            Sign out
          </Link>
        </div>
        <PrayerTeamWorkspace />
      </div>
    </main>
  );
}
