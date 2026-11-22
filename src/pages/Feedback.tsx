import { useMemo, useRef, useState } from "react";
import { ChevronRight, Download, Phone, Star } from "lucide-react";
import { toast } from "sonner";
import {
  DeleteRowButton,
  DetailField,
  DetailSection,
  EmptyState,
  ErrorPanel,
  ListScreen,
  ListSkeleton,
} from "@/components/layout/ListScreen";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime, telHref } from "@/lib/format";
import { useFeedback, useUpdateStatus } from "@/lib/queries";
import { feedbackStatusList, getStatusMeta } from "@/lib/statusMeta";
import { exportFeedbackPdf, PDF_PAGE_WIDTH } from "@/lib/feedbackPdf";
import type { FeedbackStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { FeedbackPrintView } from "@/components/feedback/FeedbackPrintView";

// ============================================================
// FEEDBACK — answers from the launch page (/feedback on the
// public site). Same shell as Applications/Inquiries: list →
// open the full response → New → Reviewed → Closed. Read-only
// answers; the only write is the status.
// ============================================================

type StatusFilter = "all" | FeedbackStatus;

const guestLabel = (row: { name: string | null; guestId: string | null; phone: string | null }) =>
  row.name?.trim() || row.guestId || row.phone || "Guest";

export default function Feedback() {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const printRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);

  const feedback = useFeedback();
  const updateStatus = useUpdateStatus();

  const rows = feedback.data ?? [];

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (filter !== "all" && row.status !== filter) return false;
      if (!query) return true;
      return [
        row.name,
        row.phone,
        row.guestId,
        row.howHeard,
        row.howHeardOther,
        row.whatWeDo,
        row.topService,
        row.stoodOut,
        row.doBetter,
        row.expectedMissing,
        row.addOneThing,
        row.wouldUse,
        row.whatWouldChange,
        row.anythingElse,
        row.questions,
        row.photoConsent,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [rows, search, filter]);

  const filters = useMemo(
    () => [
      { status: "all", label: "All", count: rows.length },
      ...feedbackStatusList.map((status) => ({
        status: status as string,
        label: getStatusMeta(status).label,
        count: rows.filter((row) => row.status === status).length,
      })),
    ],
    [rows]
  );

  const open = rows.find((row) => row.id === openId) ?? null;

  // One-click PDF: capture the off-screen document and save it.
  const downloadPdf = async () => {
    if (!open || exporting || !printRef.current) return;
    setExporting(true);
    try {
      const slug = guestLabel(open)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      await exportFeedbackPdf(
        printRef.current,
        `feedback-${slug || "guest"}-${open.createdAt.slice(0, 10)}.pdf`
      );
    } catch {
      toast.error("Couldn't build the PDF — please try again.");
    } finally {
      setExporting(false);
    }
  };

  const body = feedback.isPending ? (
    <ListSkeleton rows={4} />
  ) : feedback.isError ? (
    <ErrorPanel
      message={
        feedback.error instanceof Error
          ? feedback.error.message
          : "Couldn't load launch feedback."
      }
      onRetry={() => void feedback.refetch()}
    />
  ) : rows.length === 0 ? (
    <EmptyState
      title="No feedback yet"
      hint="Answers submitted through the launch feedback page will appear here the moment a guest hits send."
    />
  ) : filtered.length === 0 ? (
    <EmptyState
      title="Nothing matches"
      hint="Try a different search term or status filter."
    />
  ) : (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-2xl border border-border bg-card shadow-card md:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Guest</TableHead>
              <TableHead className="hidden lg:table-cell">Heard via</TableHead>
              <TableHead>Rating</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="hidden sm:table-cell">Sent</TableHead>
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((row) => (
              <TableRow
                key={row.id}
                onClick={() => setOpenId(row.id)}
                className="cursor-pointer"
              >
                <TableCell>
                  <p className="font-medium">{guestLabel(row)}</p>
                  <p className="text-xs text-muted-foreground">{row.phone ?? row.guestId ?? "—"}</p>
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                  {row.howHeard ?? "—"}
                </TableCell>
                <TableCell>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap text-sm font-medium">
                    <Star
                      size={13}
                      className="text-primary"
                      fill="currentColor"
                      aria-hidden
                    />
                    {row.rating} / 5
                  </span>
                </TableCell>
                <TableCell>
                  <span
                    className={cn(
                      "inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px]",
                      getStatusMeta(row.status).className
                    )}
                  >
                    {getStatusMeta(row.status).label}
                  </span>
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">
                  {formatDateTime(row.createdAt)}
                </TableCell>
                <TableCell>
                  <ChevronRight size={15} className="text-muted-foreground" />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile cards */}
      <div className="space-y-3 md:hidden">
        {filtered.map((row) => (
          <button
            key={row.id}
            type="button"
            onClick={() => setOpenId(row.id)}
            className="w-full rounded-2xl border border-border bg-card p-4 text-left shadow-card"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{guestLabel(row)}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {row.howHeard ?? "—"} · {row.rating}/5
                </p>
                <p className="mt-1 truncate text-xs text-muted-foreground">
                  {row.topService ?? row.whatWeDo ?? ""}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <span
                  className={cn(
                    "inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px]",
                    getStatusMeta(row.status).className
                  )}
                >
                  {getStatusMeta(row.status).label}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {formatDateTime(row.createdAt)}
                </span>
              </div>
            </div>
          </button>
        ))}
      </div>
    </>
  );

  return (
    <>
      <ListScreen
        overline="Soft launch — 8 Nov"
        title="Launch Feedback"
        description="Honest answers from the innovation studio launch — read them, mark reviewed, follow up."
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search guest, answer, service…"
        filters={filters}
        active={filter}
        onActive={(status) => setFilter(status as StatusFilter)}
      >
        {body}
      </ListScreen>

      {/* Detail */}
      <Sheet open={open !== null} onOpenChange={(openNow) => !openNow && setOpenId(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          {open && (
            <>
              <SheetHeader className="pr-8 text-left">
                <SheetTitle className="font-serif-display text-2xl">
                  {guestLabel(open)}
                </SheetTitle>
                <SheetDescription>
                  Rated {open.rating} / 5 · Sent {formatDateTime(open.createdAt)}
                </SheetDescription>
                <div className="mt-3 flex flex-wrap gap-2">
                  {open.phone && (
                    <Button asChild variant="outline" size="sm" className="rounded-full">
                      <a href={telHref(open.phone)}>
                        <Phone size={13} /> {open.phone}
                      </a>
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                    onClick={() => void downloadPdf()}
                    disabled={exporting}
                    aria-label={`Download PDF for ${guestLabel(open)}`}
                  >
                    <Download size={13} /> {exporting ? "Preparing…" : "Download PDF"}
                  </Button>
                </div>
              </SheetHeader>

              <div className="mt-6 rounded-xl border border-border bg-background/50 p-4">
                <p className="mb-2 text-xs text-muted-foreground">Feedback status</p>
                <Select
                  value={open.status}
                  disabled={updateStatus.isPending}
                  onValueChange={(value) =>
                    updateStatus.mutate({
                      table: "feedback_responses",
                      id: open.id,
                      status: value,
                    })
                  }
                >
                  <SelectTrigger className="w-full sm:w-56" aria-label="Feedback status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {feedbackStatusList.map((status) => (
                      <SelectItem key={status} value={status}>
                        {getStatusMeta(status).label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <DeleteRowButton table="feedback_responses" id={open.id} />

              <div className="mt-6 space-y-4">
                <DetailSection title="1 · The guest">
                  <DetailField label="Name" value={open.name} />
                  <DetailField label="Phone / WhatsApp" value={open.phone} />
                  <DetailField label="Guest ID (link tag)" value={open.guestId} />
                  <DetailField
                    label="How they heard"
                    value={
                      open.howHeard === "Other" && open.howHeardOther
                        ? `Other — ${open.howHeardOther}`
                        : open.howHeard
                    }
                  />
                </DetailSection>

                <DetailSection title="2 · The day">
                  <DetailField label="Overall rating" value={`${open.rating} / 5`} />
                  <DetailField
                    label="In their words, what we do"
                    value={open.whatWeDo}
                  />
                  <DetailField label="Service that interests them" value={open.topService} />
                  <DetailField label="What stood out" value={open.stoodOut} />
                </DetailSection>

                <DetailSection title="3 · Improvement">
                  <DetailField label="One thing we could do better" value={open.doBetter} />
                  <DetailField label="Expected but missing" value={open.expectedMissing} />
                  <DetailField label="They would add" value={open.addOneThing} />
                </DetailSection>

                <DetailSection title="4 · Future">
                  <DetailField label="Would use / recommend" value={open.wouldUse} />
                  <DetailField label="What would change that" value={open.whatWouldChange} />
                  <DetailField label="Anything else they didn't say" value={open.anythingElse} />
                  <DetailField label="Questions for us" value={open.questions} />
                </DetailSection>

                <DetailSection title="5 · Photos & contact">
                  <DetailField label="Photo consent" value={open.photoConsent} />
                  <DetailField
                    label="Contact for future events"
                    value={open.contactConsent}
                  />
                </DetailSection>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Off-screen A4 document the Download PDF button captures.
          Sits outside the Sheet so no slide transform distorts it. */}
      {open && (
        <div
          aria-hidden
          className="pointer-events-none fixed left-[-10000px] top-0"
          style={{ width: PDF_PAGE_WIDTH }}
        >
          {/* Capture target must stay in-flow: html2pdf clones this node into
              its own container, where fixed/off-screen styles on the clone
              collapse it to zero height and yield a blank PDF. */}
          <div ref={printRef}>
            <FeedbackPrintView feedback={open} guest={guestLabel(open)} />
          </div>
        </div>
      )}
    </>
  );
}
