import Link from "next/link";
import {
  formatParishEventDate,
  getUpcomingEvents,
} from "@/lib/parish-data";

const sermons = [
  {
    title: "True Worship: Honouring God with Both Heart and Life",
    reference: "Deuteronomy 5:11–16 · Matthew 15:1–9",
  },
  {
    title: "The Voice You Believe",
    reference: "Genesis 3:1–16 · Luke 1:36–38",
  },
  {
    title: "Divine Order vs Human Substitute",
    reference: "2 Kings 16:1–8 · Ephesians 6:1–8",
  },
];

export default async function ComingUp() {
  let events: Awaited<ReturnType<typeof getUpcomingEvents>> = [];
  let eventsError = false;

  try {
    events = await getUpcomingEvents();
  } catch (error) {
    console.error("HOMEPAGE UPCOMING EVENTS ERROR:", error);
    eventsError = true;
  }

  return (
    <section className="bg-white px-6 py-20">
      <div className="mx-auto grid max-w-5xl grid-cols-1 gap-12 md:grid-cols-2">
        <div>
          <h3 className="mb-6 font-serif text-2xl font-bold text-navy">
            Upcoming Events
          </h3>
          <div className="space-y-4">
            {eventsError ? (
              <p className="text-sm text-gray-500">
                Upcoming events are temporarily unavailable. Please check
                again later.
              </p>
            ) : events.length === 0 ? (
              <p className="text-sm text-gray-500">
                There are no upcoming events at the moment. Please check again
                soon.
              </p>
            ) : (
              events.map((event) => (
                <div
                  key={event.id}
                  className="border-l-4 border-gold py-1 pl-4"
                >
                  <p className="text-sm font-semibold text-dark-gold">
                    {formatParishEventDate(event.event_date)}
                  </p>
                  <p className="font-medium text-navy">{event.title}</p>
                </div>
              ))
            )}
          </div>
          <Link
            href="/events"
            className="mt-6 inline-block text-sm font-semibold text-dark-gold underline underline-offset-4 hover:text-gold"
          >
            View full calendar →
          </Link>
        </div>

        <div>
          <h3 className="mb-6 font-serif text-2xl font-bold text-navy">
            From Recent Sermons
          </h3>
          <div className="space-y-4">
            {sermons.map((sermon) => (
              <div
                key={sermon.title}
                className="border-l-4 border-navy-light py-1 pl-4"
              >
                <p className="font-medium text-navy">{sermon.title}</p>
                <p className="text-sm text-gray-500">{sermon.reference}</p>
              </div>
            ))}
          </div>
          <Link
            href="/sermons"
            className="mt-6 inline-block text-sm font-semibold text-dark-gold underline underline-offset-4 hover:text-gold"
          >
            Browse all sermons →
          </Link>
        </div>
      </div>
    </section>
  );
}
