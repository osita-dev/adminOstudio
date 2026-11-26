import { useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronRight, FileText, Mail, Phone } from "lucide-react";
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
import { formatDateTime, mailHref, telHref } from "@/lib/format";
import { useApplications, useJobApplications, useUpdateStatus } from "@/lib/queries";
import {
  applicationStatusList,
  getStatusMeta,
} from "@/lib/statusMeta";
import { supabase } from "@/lib/supabase";
import type { ApplicationStatus, JobApplication } from "@/lib/types";
import { cn } from "@/lib/utils";

// ============================================================
// APPLICATIONS (stage 13 B6 — the priority screen, stage 28
// gained a second source): two tabs in one inbox — the
// 20-question Content Creator form and the short CV form for
// open positions (/careers/customer-relations). Each tab keeps
// its own list → search/filter → detail sheet → pipeline
// control (optimistic, persisted to Supabase).
// ============================================================

type StatusFilter = "all" | ApplicationStatus;
type Source = "creator" | "position";

const statusChip = (status: ApplicationStatus) => (
  <span
    className={cn(
      "inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px]",
      getStatusMeta(status).className
    )}
  >
    {getStatusMeta(status).label}
  </span>
);

export default function Applications() {
  // The source tab lives in the URL (?source=position) so the
  // Dashboard's Latest activity can deep-link straight to the
  // Customer Relations tab. Tab switches replace the URL (no
  // history spam); manual tab changes keep their usual resets.
  const [searchParams, setSearchParams] = useSearchParams();
  const source: Source =
    searchParams.get("source") === "position" ? "position" : "creator";
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [openId, setOpenId] = useState<string | null>(null);

  const applications = useApplications();
  const jobApplications = useJobApplications();
  const updateStatus = useUpdateStatus();

  const creatorRows = useMemo(() => applications.data ?? [], [applications.data]);
  const jobRows = useMemo(() => jobApplications.data ?? [], [jobApplications.data]);

  // Switching source resets the view — search, filter and any
  // open detail belong to the previous tab.
  const switchSource = (next: Source) => {
    if (next === source) return;
    setSearchParams(next === "creator" ? {} : { source: next }, {
      replace: true,
    });
    setSearch("");
    setFilter("all");
    setOpenId(null);
  };

  const filteredCreators = useMemo(() => {
    const query = search.trim().toLowerCase();
    return creatorRows.filter((row) => {
      if (filter !== "all" && row.status !== filter) return false;
      if (!query) return true;
      return [
        row.fullName,
        row.location,
        row.email,
        row.interests.join(" "),
        row.experience,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [creatorRows, search, filter]);

  const filteredJobs = useMemo(() => {
    const query = search.trim().toLowerCase();
    return jobRows.filter((row) => {
      if (filter !== "all" && row.status !== filter) return false;
      if (!query) return true;
      return [row.fullName, row.email, row.phone, row.position]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [jobRows, search, filter]);

  // Status pills count the active source only.
  const activeRows: { status: ApplicationStatus }[] =
    source === "creator" ? creatorRows : jobRows;

  const filters = useMemo(
    () => [
      { status: "all", label: "All", count: activeRows.length },
      ...applicationStatusList.map((status) => ({
        status: status as string,
        label: getStatusMeta(status).label,
        count: activeRows.filter((row) => row.status === status).length,
      })),
    ],
    [activeRows]
  );

  const openCreator =
    source === "creator"
      ? creatorRows.find((row) => row.id === openId) ?? null
      : null;
  const openJob =
    source === "position"
      ? jobRows.find((row) => row.id === openId) ?? null
      : null;

  const creatorBody = applications.isPending ? (
    <ListSkeleton rows={5} />
  ) : applications.isError ? (
    <ErrorPanel
      message={
        applications.error instanceof Error
          ? applications.error.message
          : "Couldn't load applications."
      }
      onRetry={() => void applications.refetch()}
    />
  ) : creatorRows.length === 0 ? (
    <EmptyState
      title="No applications yet"
      hint="Expected once the /careers form is connected — see stages/13, Phase A."
    />
  ) : filteredCreators.length === 0 ? (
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
              <TableHead>Applicant</TableHead>
              <TableHead className="hidden lg:table-cell">Based in</TableHead>
              <TableHead className="hidden lg:table-cell">Interested in</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="hidden sm:table-cell">Applied</TableHead>
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredCreators.map((row) => (
              <TableRow
                key={row.id}
                onClick={() => setOpenId(row.id)}
                className="cursor-pointer"
              >
                <TableCell>
                  <p className="font-medium">{row.fullName}</p>
                  <p className="text-xs text-muted-foreground">{row.email}</p>
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                  {row.location}
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                  {row.interests[0] ?? "—"}
                  {row.interests.length > 1 && (
                    <span className="text-muted-foreground/70">
                      {" "}
                      +{row.interests.length - 1}
                    </span>
                  )}
                </TableCell>
                <TableCell>{statusChip(row.status)}</TableCell>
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
        {filteredCreators.map((row) => (
          <button
            key={row.id}
            type="button"
            onClick={() => setOpenId(row.id)}
            className="w-full rounded-2xl border border-border bg-card p-4 text-left shadow-card"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{row.fullName}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {row.location}
                </p>
                <p className="mt-1 truncate text-xs text-muted-foreground">
                  {row.interests[0] ?? "—"}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                {statusChip(row.status)}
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

  const jobBody = jobApplications.isPending ? (
    <ListSkeleton rows={5} />
  ) : jobApplications.isError ? (
    <ErrorPanel
      message={
        jobApplications.error instanceof Error
          ? jobApplications.error.message
          : "Couldn't load position applications."
      }
      onRetry={() => void jobApplications.refetch()}
    />
  ) : jobRows.length === 0 ? (
    <EmptyState
      title="No applications yet"
      hint="Short CV submissions from the /careers/customer-relations page land here."
    />
  ) : filteredJobs.length === 0 ? (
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
              <TableHead>Applicant</TableHead>
              <TableHead className="hidden lg:table-cell">Position</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="hidden sm:table-cell">Applied</TableHead>
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredJobs.map((row) => (
              <TableRow
                key={row.id}
                onClick={() => setOpenId(row.id)}
                className="cursor-pointer"
              >
                <TableCell>
                  <p className="font-medium">{row.fullName}</p>
                  <p className="text-xs text-muted-foreground">{row.email}</p>
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                  {row.position}
                </TableCell>
                <TableCell>{statusChip(row.status)}</TableCell>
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
        {filteredJobs.map((row) => (
          <button
            key={row.id}
            type="button"
            onClick={() => setOpenId(row.id)}
            className="w-full rounded-2xl border border-border bg-card p-4 text-left shadow-card"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{row.fullName}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {row.position}
                </p>
                <p className="mt-1 truncate text-xs text-muted-foreground">
                  {row.email}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                {statusChip(row.status)}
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

  // Source switch — sits under the header, above the status pills.
  const sourceTabs: ReactNode = (
    <div
      role="tablist"
      aria-label="Application source"
      className="inline-flex rounded-full border border-border bg-card p-1 shadow-card"
    >
      {(
        [
          { key: "creator", label: "Content Creator / Editor", count: creatorRows.length },
          { key: "position", label: "Customer Relations", count: jobRows.length },
        ] as const
      ).map((tab) => (
        <button
          key={tab.key}
          type="button"
          role="tab"
          aria-selected={source === tab.key}
          onClick={() => switchSource(tab.key)}
          className={cn(
            "rounded-full px-4 py-1.5 text-xs transition-colors",
            source === tab.key
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {tab.label} <span className="opacity-70">{tab.count}</span>
        </button>
      ))}
    </div>
  );

  return (
    <>
      <ListScreen
        overline="People — Phase 1"
        title={source === "creator" ? "Career Applications" : "Position Applications"}
        description={
          source === "creator"
            ? "Every applicant, their full response, and where they are in the pipeline."
            : "Short CV submissions for open positions — contact details, CV link, and pipeline status."
        }
        search={search}
        onSearch={setSearch}
        searchPlaceholder={
          source === "creator"
            ? "Search name, location, interest…"
            : "Search name, email, position…"
        }
        filters={filters}
        active={filter}
        onActive={(status) => setFilter(status as StatusFilter)}
        tabs={sourceTabs}
      >
        {source === "creator" ? creatorBody : jobBody}
      </ListScreen>

      {/* Detail — one sheet, content follows the active source */}
      <Sheet
        open={openCreator !== null || openJob !== null}
        onOpenChange={(openNow) => !openNow && setOpenId(null)}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          {openCreator && (
            <>
              <SheetHeader className="pr-8 text-left">
                <SheetTitle className="font-serif-display text-2xl">
                  {openCreator.fullName}
                </SheetTitle>
                <SheetDescription>
                  {openCreator.location} · Applied {formatDateTime(openCreator.createdAt)}
                </SheetDescription>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button asChild variant="outline" size="sm" className="rounded-full">
                    <a href={telHref(openCreator.phone)}>
                      <Phone size={13} /> {openCreator.phone}
                    </a>
                  </Button>
                  <Button asChild variant="outline" size="sm" className="rounded-full">
                    <a href={mailHref(openCreator.email)}>
                      <Mail size={13} /> Email
                    </a>
                  </Button>
                </div>
              </SheetHeader>

              {/* Status control */}
              <div className="mt-6 rounded-xl border border-border bg-background/50 p-4">
                <p className="mb-2 text-xs text-muted-foreground">Pipeline status</p>
                <Select
                  value={openCreator.status}
                  disabled={updateStatus.isPending}
                  onValueChange={(value) =>
                    updateStatus.mutate({
                      table: "creator_applications",
                      id: openCreator.id,
                      status: value,
                    })
                  }
                >
                  <SelectTrigger className="w-full sm:w-56" aria-label="Pipeline status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {applicationStatusList.map((status) => (
                      <SelectItem key={status} value={status}>
                        {getStatusMeta(status).label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <DeleteRowButton table="creator_applications" id={openCreator.id} />

              <div className="mt-6 space-y-4">
                <DetailSection title="1 · Personal information">
                  <DetailField label="2. Phone / WhatsApp" value={openCreator.phone} />
                  <DetailField label="3. Email" value={openCreator.email} />
                  <DetailField label="4. Based in" value={openCreator.location} />
                </DetailSection>

                <DetailSection title="2 · Creative interests">
                  <DetailField label="5. Interested in" items={openCreator.interests} />
                  <DetailField label="6. Experience" value={openCreator.experience} />
                  <DetailField label="7. Tools / equipment" items={openCreator.equipment} />
                </DetailSection>

                <DetailSection title="3 · Creative portfolio">
                  <DetailField label="8. Content experience" value={openCreator.createdBefore} />
                  <DetailField
                    label="9. Work sample"
                    value={openCreator.workSamples}
                    link
                  />
                  <DetailField label="10. Short video idea" value={openCreator.videoIdea} />
                  <DetailField
                    label="11. What makes content interesting"
                    value={openCreator.audienceInterest}
                  />
                  <DetailField
                    label="12. Good idea with limited resources"
                    value={openCreator.resourcefulness}
                  />
                </DetailSection>

                <DetailSection title="4 · Collaboration & availability">
                  <DetailField
                    label="13. Preferred collaboration"
                    value={openCreator.collaboration}
                  />
                  <DetailField
                    label="14. Available around Gbagada Phase 1"
                    value={openCreator.localAvailability}
                  />
                  <DetailField label="15. Schedule" value={openCreator.schedule} />
                  <DetailField
                    label="16. Why O Studio Innovations"
                    value={openCreator.motivation}
                  />
                </DetailSection>

                <DetailSection title="5 · Creative challenge">
                  <DetailField
                    label="17. One attention-grabbing video"
                    value={openCreator.creativeChallenge}
                  />
                  <DetailField label="18. Practical task" value={openCreator.practicalTask} />
                </DetailSection>

                <DetailSection title="6 · Final confirmation">
                  <DetailField
                    label="19a. Information accurate to the best of knowledge"
                    value={openCreator.confirmedAccuracy ? "Yes — confirmed" : "Not confirmed"}
                  />
                  <DetailField
                    label="19b. Work samples own or permissioned"
                    value={openCreator.confirmedOwnership ? "Yes — confirmed" : "Not confirmed"}
                  />
                  <DetailField label="20. Anything else" value={openCreator.finalNotes} />
                </DetailSection>
              </div>
            </>
          )}

          {openJob && <JobDetail open={openJob} updateStatus={updateStatus} />}
        </SheetContent>
      </Sheet>
    </>
  );
}

// --- Short CV application detail (stage 28) ------------------
// Contact buttons, the shared pipeline control, delete, and the
// fields the short form collects — including the uploaded PDF
// (private bucket → short-lived signed URL on click).

function JobDetail({
  open,
  updateStatus,
}: {
  open: JobApplication;
  updateStatus: ReturnType<typeof useUpdateStatus>;
}) {
  const [openingCv, setOpeningCv] = useState(false);

  // The CV file lives in the private `job-cvs` bucket — sign a
  // short-lived URL per click, never a permanent public link.
  const openCvFile = async () => {
    if (!open.cvFile) return;
    if (!supabase) {
      toast.error("Storage is not connected.");
      return;
    }
    setOpeningCv(true);
    try {
      const { data, error } = await supabase.storage
        .from("job-cvs")
        .createSignedUrl(open.cvFile, 60 * 60);
      if (error || !data?.signedUrl) {
        console.error("[Admin] CV signed URL failed:", error?.message);
        toast.error("Couldn't open the CV file — try again in a moment.");
        return;
      }
      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      console.error("[Admin] CV open failed:", err);
      toast.error("Couldn't open the CV file — try again in a moment.");
    } finally {
      setOpeningCv(false);
    }
  };

  return (
    <>
      <SheetHeader className="pr-8 text-left">
        <SheetTitle className="font-serif-display text-2xl">
          {open.fullName}
        </SheetTitle>
        <SheetDescription>
          {open.position} · Applied {formatDateTime(open.createdAt)}
        </SheetDescription>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm" className="rounded-full">
            <a href={telHref(open.phone)}>
              <Phone size={13} /> {open.phone}
            </a>
          </Button>
          <Button asChild variant="outline" size="sm" className="rounded-full">
            <a href={mailHref(open.email)}>
              <Mail size={13} /> Email
            </a>
          </Button>
          {open.cvFile && (
            <Button
              variant="outline"
              size="sm"
              className="rounded-full"
              disabled={openingCv}
              onClick={() => void openCvFile()}
            >
              <FileText size={13} /> {openingCv ? "Opening…" : "View CV (PDF)"}
            </Button>
          )}
        </div>
      </SheetHeader>

      {/* Status control — same pipeline as the creator form */}
      <div className="mt-6 rounded-xl border border-border bg-background/50 p-4">
        <p className="mb-2 text-xs text-muted-foreground">Pipeline status</p>
        <Select
          value={open.status}
          disabled={updateStatus.isPending}
          onValueChange={(value) =>
            updateStatus.mutate({
              table: "job_applications",
              id: open.id,
              status: value,
            })
          }
        >
          <SelectTrigger className="w-full sm:w-56" aria-label="Pipeline status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {applicationStatusList.map((status) => (
              <SelectItem key={status} value={status}>
                {getStatusMeta(status).label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <DeleteRowButton table="job_applications" id={open.id} />

      <div className="mt-6 space-y-4">
        <DetailSection title="Application">
          <DetailField label="Position" value={open.position} />
          <DetailField label="Phone / WhatsApp" value={open.phone} />
          <DetailField label="Email" value={open.email} />
          <DetailField label="CV / portfolio link" value={open.cvLink} link />
        </DetailSection>
      </div>
    </>
  );
}
