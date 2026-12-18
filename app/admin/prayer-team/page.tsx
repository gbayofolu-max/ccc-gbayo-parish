import { redirect } from "next/navigation";
import Link from "next/link";
import { requireRole } from "@/lib/auth/roles";
import PrayerTeamManager from "./PrayerTeamManager";

export const dynamic = "force-dynamic";

export default async function AdminPrayerTeamPage() {
  const access = await requireRole(["admin"]);
  if (!access.ok) {
    redirect(access.status === 401 ? "/admin/login" : "/admin");
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <Link href="/admin" className="text-sm font-semibold text-[#98751d] hover:underline">
          ← Admin Dashboard
        </Link>
        <div className="mb-8 mt-4">
          <h1 className="font-serif text-3xl font-bold text-navy">Prayer Ministry Team</h1>
          <p className="mt-2 text-sm text-slate-600">
            Invite trusted team members and assign private prayer requests. Team access is separate from administrator access.
          </p>
        </div>
        <PrayerTeamManager />
      </div>
    </main>
  );
}
