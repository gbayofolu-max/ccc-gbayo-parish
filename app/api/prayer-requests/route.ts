import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { notifyPrayerAdmins, recordPrayerAudit } from "@/lib/prayer-ministry/notifications";

const categories = [
  "Healing", "Family", "Financial Breakthrough",
  "Spiritual Growth", "Deliverance", "Thanksgiving", "Other",
];

export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Honeypot field: silently accept bot submissions without storing them.
    if (typeof body.website === "string" && body.website.trim()) {
      return NextResponse.json({ success: true });
    }

    const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : null;
    const email = typeof body.email === "string" ? body.email.trim().slice(0, 254) : null;
    const phone = typeof body.phone === "string" ? body.phone.trim().slice(0, 40) : null;
    const category = categories.includes(body.category) ? body.category : "Other";
    const prayer = typeof body.request === "string" ? body.request.trim() : "";
    const followUpConsent = body.follow_up_consent === true;

    if (prayer.length < 5 || prayer.length > 3000) {
      return NextResponse.json(
        { error: "Please enter a prayer request between 5 and 3,000 characters." },
        { status: 400 }
      );
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }

    if (!name && !email && !phone) {
      // Anonymous requests are allowed.
    }

    const { data: savedRequest, error } = await supabaseAdmin.from("prayer_requests").insert({
      name: name || null,
      email: email || null,
      phone: phone || null,
      category,
      request: prayer,
      follow_up_consent: followUpConsent,
    }).select("id").single();

    if (error || !savedRequest) {
      console.error("Prayer request submission failed:", error.message);
      return NextResponse.json(
        { error: "We could not submit your request. Please try again." },
        { status: 500 }
      );
    }

    await recordPrayerAudit({
      prayer_request_id: savedRequest.id,
      event_type: "request_received",
      details: { category },
    });
    await notifyPrayerAdmins({
      prayer_request_id: savedRequest.id,
      notification_type: "new_request",
      title: "New prayer request received",
      message: "A new prayer request is waiting for administrator review.",
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Invalid submission." }, { status: 400 });
  }
}
