import {
  formatParishEventDate,
  getUpcomingEvents,
  getWeeklySchedule,
} from "@/lib/parish-data";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Events & Services – CCC Gbayo Parish",
  description:
    "Weekly service schedule and upcoming events at Celestial Church of Christ Gbayo Parish, Ikorodu.",
};

export default async function EventsPage() {
  let weeklySchedule: Awaited<ReturnType<typeof getWeeklySchedule>> = [];
  let upcomingEvents: Awaited<ReturnType<typeof getUpcomingEvents>> = [];
  let scheduleError = false;
  let eventsError = false;

  try {
    [weeklySchedule, upcomingEvents] = await Promise.all([
      getWeeklySchedule(),
      getUpcomingEvents(),
    ]);
  } catch (error) {
    console.error("EVENTS PAGE DATA ERROR:", error);

    // Load each section independently if one database request fails.
    try {
      weeklySchedule = await getWeeklySchedule();
    } catch (scheduleLoadError) {
      console.error("EVENTS PAGE SCHEDULE ERROR:", scheduleLoadError);
      scheduleError = true;
    }

    try {
      upcomingEvents = await getUpcomingEvents();
    } catch (eventsLoadError) {
      console.error("EVENTS PAGE UPCOMING EVENTS ERROR:", eventsLoadError);
      eventsError = true;
    }
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <section className="bg-gradient-to-r from-navy via-navy-mid to-navy py-20 text-center">
        <h1 className="font-serif text-4xl font-bold text-gold md:text-5xl">
          Events & Service Schedule
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-white/80">
          Join us in worship and fellowship.
        </p>
      </section>

      <div className="mx-auto max-w-6xl space-y-20 px-6 py-20">
        {/* Weekly Services Section */}
        <section>
          <div className="mb-12 text-center">
            <h2 className="font-serif text-3xl font-bold text-navy md:text-4xl">
              Weekly Service Schedule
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

                  <div className="space-y-4 p-6">
                    {day.services.length === 0 ? (
                      <p className="text-sm text-gray-500">
                        No services currently listed for this day.
                      </p>
                    ) : (
                      day.services.map((service) => (
                        <div
                          key={service.id}
                          className="flex items-start gap-3 border-b border-gray-100 pb-3 last:border-0 last:pb-0"
                        >
                          <span className="mt-0.5 shrink-0 text-lg">🕐</span>
                          <div>
                            <p className="text-sm font-semibold text-dark-gold">
                              {service.time}
                            </p>
                            <p className="font-medium text-gray-800">
                              {service.name}
                            </p>
                          </div>
                        </div>
                      ))
                    )}

                    {day.note && (
                      <div className="mt-3 rounded-lg border-l-4 border-gold bg-navy p-3 shadow-md">
                        <p className="text-sm font-semibold italic text-white">
                          📌 {day.note}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Upcoming Events Section */}
        <section>
          <div className="mb-12 text-center">
            <h2 className="font-serif text-3xl font-bold text-navy md:text-4xl">
              Upcoming Events
            </h2>
            <div className="mx-auto mt-4 h-1 w-20 rounded-full bg-gold" />
          </div>

          {eventsError ? (
            <p className="rounded-xl bg-white p-8 text-center text-gray-600 shadow">
              Upcoming events are temporarily unavailable. Please check again
              later.
            </p>
          ) : upcomingEvents.length === 0 ? (
            <p className="rounded-xl bg-white p-8 text-center text-gray-600 shadow">
              There are no upcoming events at the moment. Please check again
              soon.
            </p>
          ) : (
            <div className="grid gap-8 md:grid-cols-2">
              {upcomingEvents.map((event) => (
                <div
                  key={event.id}
                  className="overflow-hidden rounded-2xl border border-gray-100 bg-white p-8 shadow-lg"
                >
                  <div className="mb-4 h-2 rounded-full bg-gold" />
                  <div className="mb-4 flex items-center gap-3">
                    <span className="text-3xl">{event.icon || "📅"}</span>
                    <p className="text-sm font-semibold text-dark-gold">
                      📅 {formatParishEventDate(event.event_date)}
                    </p>
                  </div>
                  <h3 className="mb-3 text-xl font-bold text-navy">
                    {event.title}
                  </h3>
                  {event.description && (
                    <p className="leading-relaxed text-gray-600">
                      {event.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
