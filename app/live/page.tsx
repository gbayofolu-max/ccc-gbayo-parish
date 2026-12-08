import { getWeeklySchedule } from "@/lib/parish-data";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Live Worship – CCC Gbayo Parish",
  description:
    "Join CCC Gbayo Parish for live worship online — Sunday Worship Service and other services streamed live from Ikorodu, Lagos.",
};

const YOUTUBE_CHANNEL_ID = "UCOh4DBcaHJqDCCJrL8w2vKA";

export default async function LivePage() {
  let weeklySchedule: Awaited<ReturnType<typeof getWeeklySchedule>> = [];
  let scheduleError = false;

  try {
    weeklySchedule = await getWeeklySchedule();
  } catch (error) {
    console.error("LIVE PAGE SCHEDULE ERROR:", error);
    scheduleError = true;
  }

  const sunday = weeklySchedule.find(
    (day) =>
      day.day_key.toLowerCase() === "sunday" ||
      day.day_name.toLowerCase() === "sunday"
  );

  const sundayService = sunday?.services.find((service) =>
    service.name.toLowerCase().includes("sunday worship")
  );

  return (
    <main className="min-h-screen bg-slate-50">
      {/* Hero */}
      <section className="bg-gradient-to-r from-navy via-navy-mid to-navy py-20 text-center">
        <h1 className="font-serif text-4xl font-bold text-gold md:text-5xl">
          Worship With Us Live
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-white/80">
          Wherever you are, you can pray, worship, grow, and serve with CCC
          Gbayo Parish.
        </p>
      </section>

      <div className="mx-auto max-w-5xl space-y-20 px-6 py-20">
        {/* Live Player */}
        <section>
          <div className="overflow-hidden rounded-2xl border border-navy-light/20 bg-navy shadow-xl">
            <div className="relative w-full" style={{ paddingBottom: "56.25%" }}>
              <iframe
                className="absolute inset-0 h-full w-full"
                src={`https://www.youtube.com/embed/live_stream?channel=${YOUTUBE_CHANNEL_ID}`}
                title="CCC Gbayo Parish Live Worship"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>
          </div>
          <p className="mt-4 text-center text-sm text-navy-light/70">
            Not seeing a live video? We're not streaming right now — check our
            schedule below, or watch past services on our{" "}
            <a
              href={`https://www.youtube.com/channel/${YOUTUBE_CHANNEL_ID}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-dark-gold underline hover:text-gold"
            >
              YouTube channel
            </a>
            .
          </p>
        </section>

        {/* Main Sunday Highlight */}
        <section className="rounded-2xl border border-gray-100 bg-white p-8 text-center shadow-lg md:p-12">
          <h2 className="font-serif text-2xl font-bold text-navy md:text-3xl">
            Main Sunday Worship Service
          </h2>
          <p className="mt-2 text-lg text-navy-light">
            {sundayService
              ? `Every Sunday, ${sundayService.time} (Lagos time)`
              : "Please check the full weekly schedule for current service times."}
          </p>
          <div className="mx-auto mt-4 h-1 w-16 rounded-full bg-gold" />
          <p className="mt-4 text-navy-light/80">
            This is our main weekly gathering — but every service throughout
            the week is open to you, whether in person or online.
          </p>
        </section>

        {/* Full Weekly Schedule */}
        <section>
          <div className="mb-12 text-center">
            <h2 className="font-serif text-3xl font-bold text-navy md:text-4xl">
              Full Weekly Schedule
            </h2>
            <div className="mx-auto mt-4 h-1 w-20 rounded-full bg-gold" />
          </div>

          {scheduleError ? (
            <p className="rounded-xl bg-white p-8 text-center text-gray-600 shadow">
              The weekly service schedule is temporarily unavailable. Please
              check again later.
            </p>
          ) : weeklySchedule.length === 0 ? (
            <p className="rounded-xl bg-white p-8 text-center text-gray-600 shadow">
              No weekly services are currently listed.
            </p>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {weeklySchedule.map((day) => (
                <div
                  key={day.id}
                  className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-lg transition-shadow hover:shadow-xl"
                >
                  <div className="bg-gradient-to-r from-navy to-navy-mid px-6 py-4">
                    <h3 className="text-xl font-bold text-gold">
                      {day.day_name}
                    </h3>
                  </div>
                  <div className="space-y-3 px-6 py-5">
                    {day.services.length === 0 ? (
                      <p className="text-sm text-gray-500">
                        No services currently listed for this day.
                      </p>
                    ) : (
                      day.services.map((service) => (
                        <div
                          key={service.id}
                          className="flex justify-between gap-4 text-sm"
                        >
                          <span className="font-medium text-navy">
                            {service.name}
                          </span>
                          <span className="whitespace-nowrap text-navy-light/70">
                            {service.time}
                          </span>
                        </div>
                      ))
                    )}
                    {day.note && (
                      <p className="mt-2 border-t border-gray-100 pt-2 text-xs italic text-dark-gold">
                        📌 {day.note}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Contact */}
        <section className="rounded-2xl bg-gradient-to-r from-navy via-navy-mid to-navy p-8 text-center shadow-xl md:p-12">
          <h2 className="font-serif text-2xl font-bold text-gold md:text-3xl">
            Questions or Prayer Requests?
          </h2>
          <p className="mt-4 text-white/80">
            Reach out to us directly — we'd love to hear from you.
          </p>
          <a
            href="tel:+2348035697667"
            className="mt-6 inline-block rounded-full bg-gold px-8 py-3 font-semibold text-navy shadow-glow transition-transform hover:scale-105"
          >
            📞 +234 803 569 7667
          </a>
        </section>
      </div>
    </main>
  );
}
