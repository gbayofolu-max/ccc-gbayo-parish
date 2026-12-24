import "server-only";
import { Resend } from "resend";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });
}

export async function sendPrayerTeamInvitation({
  email,
  fullName,
  actionLink,
}: {
  email: string;
  fullName: string;
  actionLink: string;
}): Promise<{ ok: true; id?: string } | { ok: false; error: string }> {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    console.error("Prayer Team email delivery is missing RESEND_API_KEY.");
    return {
      ok: false,
      error: "Email delivery is not configured on the server.",
    };
  }

  try {
    const resend = new Resend(apiKey);
    const name = escapeHtml(fullName || "there");
    const link = escapeHtml(actionLink);

    const { data, error } = await resend.emails.send({
      from: "CCC Gbayo Parish <notifications@cccgbayoparish.org>",
      to: [email],
      replyTo: "info@cccgbayoparish.org",
      subject: "Your CCC Gbayo Parish Prayer Ministry invitation",
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#172033;line-height:1.7">
          <div style="background:#101c36;padding:28px;text-align:center">
            <h1 style="color:#d6b45b;margin:0">CCC Gbayo Parish</h1>
            <p style="color:#ffffff;margin:8px 0 0">Prayer Ministry</p>
          </div>
          <div style="padding:28px;border:1px solid #e5e7eb">
            <h2 style="color:#172033">Your invitation is ready</h2>
            <p>Hello ${name},</p>
            <p>You have been invited to join the CCC Gbayo Parish Prayer Ministry workspace.</p>
            <p>Use the button below to verify your invitation and create your personal password.</p>
            <p style="text-align:center;margin:30px 0">
              <a href="${link}" style="display:inline-block;background:#d6b45b;color:#101c36;text-decoration:none;padding:14px 25px;border-radius:7px;font-weight:bold">
                Activate Prayer Ministry Account
              </a>
            </p>
            <p>If the button does not work, copy this link into your browser:</p>
            <p style="word-break:break-all"><a href="${link}">${link}</a></p>
            <p>If you were not expecting this invitation, you can ignore this email.</p>
            <p>God bless you,<br><strong>CCC Gbayo Parish</strong></p>
          </div>
        </div>
      `,
      text: `Hello ${fullName || "there"},

You have been invited to join the CCC Gbayo Parish Prayer Ministry workspace.

Open this link to verify your invitation and create your personal password:

${actionLink}

If you were not expecting this invitation, you can ignore this email.

God bless you,
CCC Gbayo Parish`,
    });

    if (error) {
      console.error("Prayer Team email delivery failed:", error.message);
      return {
        ok: false,
        error: "The invitation was generated, but the email provider could not deliver it.",
      };
    }

    return { ok: true, id: data?.id };
  } catch (cause) {
    console.error(
      "Prayer Team email delivery exception:",
      cause instanceof Error ? cause.message : "Unknown error"
    );

    return {
      ok: false,
      error: "The invitation email could not be sent. Please try again.",
    };
  }
}
