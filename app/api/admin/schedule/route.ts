import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status });
}

export async function GET() {
  const access = await requireRole(["admin"]);
  if (!access.ok) return json({ error: access.error }, access.status);

  try {
    const { data: days, error: daysError } = await supabaseAdmin
      .from("weekly_schedule_days")
      .select("id, day_key, day_name, day_order, note, is_active")
      .order("day_order", { ascending: true });

    if (daysError) return json({ error: daysError.message }, 500);

    const { data: services, error: servicesError } = await supabaseAdmin
      .from("weekly_schedule_services")
      .select("id, day_id, service_name, service_time, sort_order, is_active")
      .order("sort_order", { ascending: true });

    if (servicesError) return json({ error: servicesError.message }, 500);

    const schedule = (days ?? []).map((day) => ({
      ...day,
      services: (services ?? []).filter((service) => service.day_id === day.id),
    }));

    return json({ schedule });
  } catch (error) {
    console.error("ADMIN SCHEDULE GET ERROR:", error);
    return json({ error: "Could not load the weekly schedule." }, 500);
  }
}

export async function PUT(req: NextRequest) {
  const access = await requireRole(["admin"]);
  if (!access.ok) return json({ error: access.error }, access.status);

  try {
    const body = await req.json().catch(() => null);

    if (!body || !Array.isArray(body.days) || body.days.length !== 6) {
      return json({ error: "Submit all six schedule days." }, 400);
    }

    const { data: existingDays, error: daysError } = await supabaseAdmin
      .from("weekly_schedule_days")
      .select("id, day_key");

    if (daysError) return json({ error: daysError.message }, 500);

    const validDayIds = new Set((existingDays ?? []).map((day) => day.id));
    const submittedIds = new Set<string>();

    for (const day of body.days) {
      if (
        !day ||
        typeof day.id !== "string" ||
        !UUID.test(day.id) ||
        !validDayIds.has(day.id) ||
        submittedIds.has(day.id)
      ) {
        return json(
          { error: "The submitted schedule contains an invalid day." },
          400
        );
      }

      submittedIds.add(day.id);

      if (
        (day.note !== null && typeof day.note !== "string") ||
        (typeof day.note === "string" && day.note.length > 500) ||
        typeof day.is_active !== "boolean" ||
        !Array.isArray(day.services) ||
        day.services.length > 30
      ) {
        return json(
          { error: `Invalid schedule details for ${day.day_key}.` },
          400
        );
      }

      const names = new Set<string>();

      for (const service of day.services) {
        if (!service || typeof service !== "object") {
          return json(
            { error: `Invalid service in ${day.day_key}.` },
            400
          );
        }

        const name =
          typeof service.service_name === "string"
            ? service.service_name.trim().replace(/\s+/g, " ")
            : "";

        const time =
          typeof service.service_time === "string"
            ? service.service_time.trim()
            : "";

        if (
          !name ||
          name.length > 150 ||
          !time ||
          time.length > 80 ||
          !Number.isInteger(service.sort_order) ||
          service.sort_order < 0 ||
          typeof service.is_active !== "boolean" ||
          names.has(name.toLowerCase())
        ) {
          return json(
            { error: `Invalid or duplicate service in ${day.day_key}.` },
            400
          );
        }

        names.add(name.toLowerCase());
      }
    }

    if (submittedIds.size !== validDayIds.size) {
      return json(
        { error: "All six schedule days must be included." },
        400
      );
    }

    // One database function call saves the entire schedule transactionally.
    const { error: saveError } = await supabaseAdmin.rpc(
      "save_weekly_schedule",
      { p_days: body.days }
    );

    if (saveError) {
      console.error("ADMIN SCHEDULE SAVE ERROR:", saveError);
      return json(
        {
          error:
            "Could not save the weekly schedule. Please check the database function and try again.",
        },
        500
      );
    }

    return json({
      success: true,
      message: "Weekly schedule saved.",
    });
  } catch (error) {
    console.error("ADMIN SCHEDULE PUT ERROR:", error);
    return json(
      { error: "Could not save the weekly schedule." },
      500
    );
  }
}
