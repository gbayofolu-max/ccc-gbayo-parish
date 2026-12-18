import Link from "next/link";

export default function PrayerRequestCard() {
  return (
    <section className="bg-[#f8f7f2] px-4 py-12">
      <div className="mx-auto max-w-6xl">
        <div className="relative overflow-hidden rounded-3xl border border-[#d4af37]/30 bg-gradient-to-r from-[#0A1628] via-[#172d49] to-[#0A1628] px-6 py-9 shadow-xl sm:px-10">
          <div className="relative z-10 flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#e3c56c]">You are not alone</p>
              <h2 className="mt-2 font-serif text-3xl font-bold text-white">How Can We Pray for You?</h2>
              <p className="mt-3 leading-7 text-white/75">
                Whatever the need, we believe in the power of prayer. Share your request privately with our parish prayer ministry.
              </p>
            </div>
            <Link href="/prayer-request" className="shrink-0 rounded-xl border border-[#e3c56c] bg-[#d4af37] px-7 py-3 font-semibold text-[#0A1628] shadow-lg transition hover:bg-[#edcf70]">
              Send a Prayer Request →
            </Link>
          </div>
          <div className="pointer-events-none absolute -right-10 -top-20 h-64 w-64 rounded-full border border-white/10" />
        </div>
      </div>
    </section>
  );
}
