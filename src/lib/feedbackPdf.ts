/**
 * feedbackPdf — one-click PDF export for a rendered feedback document.
 * html2pdf.js (jsPDF + html2canvas) rasterizes the node at 2× for a sharp
 * A4 file and saves it straight to disk; nothing leaves the browser.
 */
import html2pdf from "html2pdf.js";

/** A4 portrait at 96dpi — the width FeedbackPrintView is laid out for. */
export const PDF_PAGE_WIDTH = 794;

/**
 * html2pdf's bundled types omit `pagebreak` and jsPDF's `hotfixes`; the
 * runtime supports both. `px_scaling` is required: without it jsPDF's px
 * unit disagrees with html2canvas's, so the page image is drawn ~178%
 * oversized and crops off the A4 sheet.
 */
type PdfOptions = Omit<Parameters<InstanceType<typeof html2pdf.Worker>["set"]>[0], "jsPDF"> & {
  jsPDF?: {
    unit?: string;
    format?: string | [number, number];
    orientation?: "portrait" | "landscape";
    hotfixes?: string[];
  };
  pagebreak?: { mode: ("css" | "legacy" | "auto" | "avoid-all")[] };
};

export async function exportFeedbackPdf(node: HTMLElement, filename: string): Promise<void> {
  const options: PdfOptions = {
    margin: 0,
    filename,
    image: { type: "jpeg", quality: 0.95 },
    html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff" },
    jsPDF: {
      unit: "px",
      format: "a4",
      orientation: "portrait",
      hotfixes: ["px_scaling"],
    },
    pagebreak: { mode: ["css", "legacy"] },
  };

  const worker = html2pdf().set(options).from(node);
  await worker.to("canvas");

  // A zero-size capture would otherwise silently produce an empty PDF.
  const canvas: { width?: number; height?: number } | null = await worker.get("canvas");
  if (!canvas?.width || !canvas?.height) {
    throw new Error("Feedback capture produced an empty canvas.");
  }

  await worker.to("pdf");
  await worker.save();
}
