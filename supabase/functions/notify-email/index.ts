// ============================================================
// NOTIFY EMAIL (Phase F2) — Supabase Edge Function
//
// Invoked by Supabase Database Webhooks on INSERT into the
// three public forms' tables and sends one email per
// submission through Resend, to ADMIN_EMAIL.
//
// The public website never talks to this function — all
// notification logic lives on the admin/Supabase side of the
// split (the site only ever INSERTs rows).
//
// Setup (one time):
//   1. supabase functions deploy notify-email --no-verify-jwt
//   2. supabase secrets set RESEND_API_KEY=re_... ADMIN_EMAIL=you@example.com
//   3. Dashboard -> Database -> Webhooks -> create one webhook
//      per table (creator_applications, project_inquiries,
//      studio_bookings), event INSERT, "Invoke a function":
//      notify-email
//
// Payload: handles both webhook body shapes (records[] array
// from current Supabase, and the legacy single `record`).
// ============================================================

const ADMIN_EMAIL = Deno.env.get("ADMIN_EMAIL") ?? "";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
// Untouched by a verified Resend domain. Once you verify your
// own domain in Resend, swap this for e.g. "O Studio <alerts@ostudioinnovations.com>".
const FROM = "O Studio Website <onboarding@resend.dev>";

interface WebhookPayload {
  type?: string;
  table?: string;
  records?: Array<Record<string, unknown>>;
  record?: Record<string, unknown>;
}

const asText = (value: unknown): string => (typeof value === "string" ? value : "");

// Minutes -> "2 hrs", "1 hr 30 min", "45 min" — the same wording
// the admin dashboard uses, so the two never disagree.
const asDuration = (value: unknown): string => {
  if (typeof value !== "number" || value <= 0) return "";
  const hrs = Math.floor(value / 60);
  const mins = value % 60;
  if (hrs && mins) return `${hrs} hr${hrs > 1 ? "s" : ""} ${mins} min`;
  if (hrs) return `${hrs} hr${hrs > 1 ? "s" : ""}`;
  return `${mins} min`;
};

interface EmailCopy {
  subject: string;
  text: string;
}

const describe = (table: string, row: Record<string, unknown>): EmailCopy => {
  const name = asText(row.name) || asText(row.full_name) || "Someone";
  const contact = [`Name:  ${name}`, `Email: ${asText(row.email)}`, `Phone: ${asText(row.phone)}`];

  if (table === "creator_applications") {
    const interests = Array.isArray(row.interests) ? row.interests.join(", ") : "";
    return {
      subject: `[O Studio] New application - ${name}`,
      text: [
        "NEW CREATOR APPLICATION",
        "",
        ...contact,
        `Location: ${asText(row.location)}`,
        interests ? `Interests: ${interests}` : undefined,
        `Experience: ${asText(row.experience)}`,
        "",
        "Open the admin dashboard -> Applications to review it.",
      ]
        .filter((line): line is string => line !== undefined)
        .join("\n"),
    };
  }

  if (table === "project_inquiries") {
    const extra = asText(row.additional_requirements);
    return {
      subject: `[O Studio] New brief - ${name}`,
      text: [
        "NEW PROJECT BRIEF",
        "",
        ...contact,
        `Service: ${asText(row.service)}`,
        `Type:    ${asText(row.project_type)}`,
        `Budget:  ${asText(row.budget_range)}`,
        `Event:   ${asText(row.event_date) || "-"}`,
        `Location: ${asText(row.location) || "-"}`,
        "",
        "Brief:",
        asText(row.description),
        extra ? "" : undefined,
        extra ? `Extra requirements: ${extra}` : undefined,
        "",
        "Open the admin dashboard -> Inquiries to respond.",
      ]
        .filter((line): line is string => line !== undefined)
        .join("\n"),
    };
  }

  // studio_bookings — the mode decides which setup lines apply.
  // Every line is optional: the columns only exist once
  // studio_bookings_migration.sql has been run, and until then the
  // same details arrive readable inside `notes`.
  const notes = asText(row.notes);
  const modeRaw = asText(row.mode);
  const prefix = asText(row.purpose).match(/^\[(Space only|With O Studio)\]\s*/);
  const mode =
    modeRaw === "space"
      ? "Space only"
      : modeRaw === "crew"
        ? "With O Studio"
        : prefix
          ? prefix[1]
          : "";
  const purpose = asText(row.purpose).replace(/^\[(Space only|With O Studio)\]\s*/, "");
  const people =
    typeof row.party_size === "number" && row.party_size > 0 ? `${row.party_size}` : "";
  const duration = asDuration(row.duration_minutes);
  const deliverables = Array.isArray(row.deliverables)
    ? row.deliverables
        .map((d) => asText(d))
        .filter((d) => d !== "")
        .join(", ")
    : "";

  const spaceOnlySetup = [
    row.guest_gear ? `Bringing:    ${asText(row.guest_gear)}` : undefined,
    row.studio_gear ? `Needs from:  ${asText(row.studio_gear)}` : undefined,
    row.needs_technician ? `Technician:  ${asText(row.needs_technician)}` : undefined,
    row.load_in ? `Load-in:     ${asText(row.load_in)}` : undefined,
  ];

  const crewSetup = [
    deliverables ? `Deliver:     ${deliverables}` : undefined,
    row.usage ? `Used for:    ${asText(row.usage)}` : undefined,
    row.turnaround ? `Turnaround:  ${asText(row.turnaround)}` : undefined,
  ];

  const setup =
    mode === "Space only" ? spaceOnlySetup : mode === "With O Studio" ? crewSetup : [];

  return {
    subject: mode
      ? `[O Studio] New booking (${mode.toLowerCase()}) - ${name}`
      : `[O Studio] New booking - ${name}`,
    text: [
      "NEW STUDIO BOOKING REQUEST",
      "",
      ...contact,
      `Studio:  ${asText(row.studio)}`,
      `When:    ${asText(row.booking_date)} ${asText(row.booking_time)}` +
        (duration ? ` (${duration})` : ""),
      mode ? `Mode:    ${mode}` : undefined,
      people ? `People:  ${people}` : undefined,
      `Purpose: ${purpose}`,
      ...setup,
      notes ? `Notes:   ${notes}` : undefined,
      "",
      "Open the admin dashboard -> Bookings to confirm or decline.",
    ]
      .filter((line): line is string => line !== undefined)
      .join("\n"),
  };
};

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

Deno.serve(async (req: Request): Promise<Response> => {
  // Only calls signed by Supabase's own webhook (service key) pass.
  const auth = req.headers.get("Authorization") ?? "";
  if (auth !== `Bearer ${SERVICE_KEY}`) {
    // Prefix only — never the full key — so a 401 in the logs is diagnosable.
    console.error("[notify-email] rejected call, auth prefix:", auth.slice(0, 24));
    return json({ error: "unauthorized" }, 401);
  }

  if (!RESEND_API_KEY || !ADMIN_EMAIL) {
    return json({ error: "RESEND_API_KEY / ADMIN_EMAIL secrets are not set" }, 500);
  }

  let payload: WebhookPayload;
  try {
    payload = (await req.json()) as WebhookPayload;
  } catch {
    return json({ error: "unreadable payload" }, 400);
  }

  const table = payload.table ?? "";
  const rows: Array<Record<string, unknown>> =
    payload.records ?? (payload.record ? [payload.record] : []);
  if (!table || rows.length === 0) return json({ ok: true, skipped: "no records" });

  const sent: string[] = [];
  for (const row of rows) {
    const { subject, text } = describe(table, row);
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: FROM, to: [ADMIN_EMAIL], subject, text }),
    });
    if (res.ok) {
      sent.push(subject);
    } else {
      console.error("[notify-email] resend failed", res.status, await res.text());
    }
  }

  return json({ ok: true, sent });
});
