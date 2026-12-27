import DeckEditor from "./DeckEditor";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/roles";
import LogoutButton from "@/components/admin/LogoutButton";

export default async function PreacherStudio() {
  const access = await requireRole(["preacher", "admin"]);

  if (!access.ok) {
    redirect("/admin/login?redirectTo=/preacher");
  }

  return (
    <main className="min-h-screen bg-slate-50 pb-12">
      <header className="bg-navy px-6 py-8 text-white">
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold">
              CCC Gbayo Parish
            </p>
            <LogoutButton />
          </div>
          <h1 className="mt-6 font-serif text-3xl font-bold md:text-4xl">
            Preacher Studio
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/75">
            Prepare your sermon, refine your slides and review your
            presentation in a quiet, dedicated workspace.
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-6 px-6 pt-8">
        <DeckEditor />

        <section>
          <h2 className="mb-3 font-serif text-xl font-bold text-navy">
            Preparation workflow
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ["01", "Review", "Create a sermon or open an assigned one."],
              ["02", "Prepare", "Refine slides and private notes."],
              ["03", "Approve", "Confirm the deck is ready for service."],
            ].map(([number, title, description]) => (
              <div key={number} className="rounded-xl border border-navy/10 bg-white p-5">
                <p className="text-xs font-bold text-dark-gold">{number}</p>
                <h3 className="mt-2 font-serif text-lg font-bold text-navy">{title}</h3>
                <p className="mt-1 text-sm text-navy-light/70">{description}</p>
              </div>
            ))}
          </div>
        </section>

        <p className="text-xs text-navy-light/70">
          Private preparation workspace · Live projection remains with the service operator.
        </p>
      </div>
    </main>
  );
}
