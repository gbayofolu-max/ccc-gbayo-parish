import { SermonLibrary } from "@/components/SermonLibrary";

export const metadata = {
  title: "Sermon Library | CCC Gbayo Parish",
  description:
    "Browse sermons, scripture references, presentations and available audio or video messages from CCC Gbayo Parish.",
};

export default function SermonsPage() {
  return (
    <main className="min-h-screen bg-slate-950 px-4 py-12 md:px-8">
      <section className="mx-auto max-w-6xl">
        <div className="mb-10 text-center">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.25em] text-gold">
            C.C.C. Gbayo Parish Ikorodu
          </p>
          <h1 className="font-serif text-4xl font-bold text-gold md:text-5xl">
            Sermon Library
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-gray-300 md:text-base">
            Explore messages from our services, revisit the scriptures, and
            access available sermon presentations and recordings.
          </p>
        </div>

        <SermonLibrary />
      </section>
    </main>
  );
}
