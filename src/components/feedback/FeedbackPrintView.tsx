/**
 * FeedbackPrintView — the shareable document version of the feedback
 * preview: same header, meta and five sections as the Sheet, laid out on
 * a white A4-width page so the exported PDF reads like a clean report.
 * Rendered off-screen by Feedback.tsx and captured by feedbackPdf.ts.
 */
import type { CSSProperties } from "react";
import { formatDateTime } from "@/lib/format";
import { getStatusMeta } from "@/lib/statusMeta";
import type { Feedback } from "@/lib/types";

type FeedbackPrintViewProps = {
  feedback: Feedback;
  /** Display name for the header (guestLabel from the page). */
  guest: string;
};

type PrintRow = { label: string; value: string | null };

const EMPTY = "—";

/** Explicit hex colors: the document must render identically off-screen. */
const styles = {
  page: {
    // Fill whatever width html2pdf's capture container provides (794px live).
    width: "100%",
    boxSizing: "border-box",
    background: "#ffffff",
    color: "#111827",
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
    fontSize: 12,
    lineHeight: 1.55,
    padding: "48px 52px",
  } as CSSProperties,
  overline: {
    fontSize: 9.5,
    fontWeight: 600,
    letterSpacing: "0.14em",
    textTransform: "uppercase",
    color: "#6b7280",
  } as CSSProperties,
  title: { fontSize: 24, fontWeight: 700, marginTop: 10 } as CSSProperties,
  meta: { fontSize: 11.5, color: "#4b5563", marginTop: 6 } as CSSProperties,
  divider: { borderTop: "1px solid #e5e7eb", margin: "22px 0 0" } as CSSProperties,
  section: {
    breakInside: "avoid",
    pageBreakInside: "avoid",
    marginTop: 20,
  } as CSSProperties,
  sectionTitle: {
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: "0.1em",
    textTransform: "uppercase",
    color: "#111827",
    borderBottom: "1px solid #e5e7eb",
    paddingBottom: 6,
  } as CSSProperties,
  row: { display: "flex", gap: 16, marginTop: 10 } as CSSProperties,
  label: { width: 210, flexShrink: 0, color: "#6b7280", fontSize: 11.5 } as CSSProperties,
  value: { flex: 1, color: "#111827", fontSize: 12, whiteSpace: "pre-wrap" } as CSSProperties,
  footer: {
    marginTop: 28,
    paddingTop: 12,
    borderTop: "1px solid #e5e7eb",
    fontSize: 10,
    color: "#9ca3af",
  } as CSSProperties,
};

const Row = ({ label, value }: PrintRow) => (
  <div style={styles.row}>
    <span style={styles.label}>{label}</span>
    <span style={styles.value}>{value?.trim() ? value : EMPTY}</span>
  </div>
);

export function FeedbackPrintView({ feedback, guest }: FeedbackPrintViewProps) {
  const howHeard =
    feedback.howHeard === "Other" && feedback.howHeardOther
      ? `Other — ${feedback.howHeardOther}`
      : feedback.howHeard;

  const sections: { title: string; rows: PrintRow[] }[] = [
    {
      title: "1 · The guest",
      rows: [
        { label: "Name", value: feedback.name },
        { label: "Phone / WhatsApp", value: feedback.phone },
        { label: "Guest ID (link tag)", value: feedback.guestId },
        { label: "How they heard", value: howHeard },
      ],
    },
    {
      title: "2 · The day",
      rows: [
        { label: "Overall rating", value: `${feedback.rating} / 5` },
        { label: "In their words, what we do", value: feedback.whatWeDo },
        { label: "Service that interests them", value: feedback.topService },
        { label: "What stood out", value: feedback.stoodOut },
      ],
    },
    {
      title: "3 · Improvement",
      rows: [
        { label: "One thing we could do better", value: feedback.doBetter },
        { label: "Expected but missing", value: feedback.expectedMissing },
        { label: "They would add", value: feedback.addOneThing },
      ],
    },
    {
      title: "4 · Future",
      rows: [
        { label: "Would use / recommend", value: feedback.wouldUse },
        { label: "What would change that", value: feedback.whatWouldChange },
        { label: "Anything else they didn't say", value: feedback.anythingElse },
        { label: "Questions for us", value: feedback.questions },
      ],
    },
    {
      title: "5 · Photos & contact",
      rows: [
        { label: "Photo consent", value: feedback.photoConsent },
        { label: "Contact for future events", value: feedback.contactConsent },
      ],
    },
  ];

  return (
    <div style={styles.page}>
      <div style={styles.overline}>O Studio Innovations · Launch Feedback</div>
      <h1 style={styles.title}>{guest}</h1>
      <div style={styles.meta}>
        Rated {feedback.rating} / 5 · Sent {formatDateTime(feedback.createdAt)} · Status{" "}
        {getStatusMeta(feedback.status).label}
        {feedback.phone ? ` · ${feedback.phone}` : ""}
        {feedback.guestId ? ` · ${feedback.guestId}` : ""}
      </div>
      <div style={styles.divider} />

      {sections.map((section) => (
        <section key={section.title} style={styles.section}>
          <div style={styles.sectionTitle}>{section.title}</div>
          {section.rows.map((row) => (
            <Row key={row.label} label={row.label} value={row.value} />
          ))}
        </section>
      ))}

      <div style={styles.footer}>
        Exported from ostudioAdmin on {formatDateTime(new Date().toISOString())} ·
        ostudioinnovations.com
      </div>
    </div>
  );
}
