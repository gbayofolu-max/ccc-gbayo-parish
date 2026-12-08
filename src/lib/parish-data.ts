import { supabaseAdmin } from "@/lib/supabase/server";

function getLagosDate(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );

  return `${values.year}-${values.month}-${values.day}`;
}

export async function getWeeklySchedule() {
  const { data: days, error: daysError } = await supabaseAdmin
    .from("weekly_schedule_days")
    .select("id, day_key, day_name, day_order, note, is_active")
    .eq("is_active", true)
    .order("day_order", { ascending: true });

  if (daysError) {
    console.error("PUBLIC WEEKLY SCHEDULE ERROR:", daysError);
    throw new Error("Could not load the weekly service schedule.");
  }

  const dayIds = (days ?? []).map((day) => day.id);

  if (dayIds.length === 0) return [];

  const { data: services, error: servicesError } = await supabaseAdmin
    .from("weekly_schedule_services")
    .select("id, day_id, service_name, service_time, sort_order, is_active")
    .in("day_id", dayIds)
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  if (servicesError) {
    console.error("PUBLIC WEEKLY SERVICES ERROR:", servicesError);
    throw new Error("Could not load the weekly services.");
  }

  return (days ?? []).map((day) => ({
    ...day,
    services: (services ?? [])
      .filter((service) => service.day_id === day.id)
      .map((service) => ({
        id: service.id,
        name: service.service_name,
        time: service.service_time,
      })),
  }));
}

export async function getUpcomingEvents() {
  const { data, error } = await supabaseAdmin
    .from("parish_events")
    .select("id, title, event_date, icon, description")
    .eq("is_published", true)
    .gte("event_date", getLagosDate())
    .order("event_date", { ascending: true });

  if (error) {
    console.error("PUBLIC UPCOMING EVENTS ERROR:", error);
    throw new Error("Could not load upcoming parish events.");
  }

  return data ?? [];
}

export function formatParishEventDate(date: string): string {
  return new Intl.DateTimeFormat("en-NG", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(new Date(`${date}T12:00:00`));
}
