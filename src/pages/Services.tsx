import { useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ChevronRight, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import {
  EmptyState,
  ErrorPanel,
  ListScreen,
  ListSkeleton,
} from "@/components/layout/ListScreen";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/format";
import { uploadToMedia } from "@/lib/storage";
import {
  SERVICE_ICON_OPTIONS,
  SERVICE_OPTIONS,
  useDeleteService,
  usePortfolioFilters,
  useSaveService,
  useServices,
  type CmsService,
  type ServiceDraft,
  type ServiceStep,
} from "@/lib/content";
import { cn } from "@/lib/utils";

// ============================================================
// SERVICES (stage 17a) — the CMS screen for the six service
// categories: edit copy, ordering, process steps and media.
// Same furniture as Portfolio (uploads + unsaved-changes draft
// guard). Saves to public.service_categories; the site reads
// the same rows, seed data is fallback only.
// ============================================================

type StatusFilter = "all" | "live" | "draft";

type UploadField = "poster" | "video";

/** What a draft belongs to: the new-service form, or one service's id. */
type DraftKey = "create" | string;

interface ServiceForm {
  slug: string;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  whoItsFor: string;
  included: string;
  deliverables: string;
  subServices: string;
  process: ServiceStep[];
  startingPrice: string;
  related: string[];
  icon: string;
  mediaPoster: string;
  mediaVideo: string;
  mediaAlt: string;
  sortOrder: string;
  published: boolean;
}

const blankForm = (): ServiceForm => ({
  slug: "",
  name: "",
  shortName: "",
  tagline: "",
  description: "",
  whoItsFor: "",
  included: "",
  deliverables: "",
  subServices: "",
  process: [{ title: "", description: "" }],
  startingPrice: "",
  related: [],
  icon: "",
  mediaPoster: "",
  mediaVideo: "",
  mediaAlt: "",
  sortOrder: "0",
  published: true,
});

const formFromService = (service: CmsService): ServiceForm => ({
  slug: service.slug,
  name: service.name,
  shortName: service.shortName,
  tagline: service.tagline,
  description: service.description,
  whoItsFor: service.whoItsFor,
  included: service.included.join("\n"),
  deliverables: service.deliverables.join("\n"),
  subServices: service.subServices.join("\n"),
  process:
    service.process.length > 0
      ? service.process.map((step) => ({ ...step }))
      : [{ title: "", description: "" }],
  startingPrice: service.startingPrice ?? "",
  related: [...service.relatedProjectCategories],
  icon: service.icon,
  mediaPoster: service.media?.poster ?? "",
  mediaVideo: service.media?.video ?? "",
  mediaAlt: service.media?.alt ?? "",
  sortOrder: String(service.sortOrder),
  published: service.published,
});

const isUrl = (value: string): boolean => {
  const v = value.trim();
  return v.startsWith("http://") || v.startsWith("https://") || v.startsWith("/");
};

const lineList = (value: string): string[] =>
  value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

const liveChip = "border-emerald-500/40 bg-emerald-500/10 text-emerald-500";
const draftChip = "border-border bg-secondary text-muted-foreground";

// --- Form furniture (local to this screen) ------------------

function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-border p-4">
      <p className="mb-3 text-xs tracking-widest-plus uppercase text-primary">{title}</p>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <Label className="mb-1.5 block text-xs font-normal text-muted-foreground">
        {label}
      </Label>
      {children}
      {hint ? (
        <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>
      ) : null}
      {error ? (
        <p className="mt-1 text-[11px] font-medium text-destructive">{error}</p>
      ) : null}
    </div>
  );
}

function UploadButton({
  label,
  pending,
  onClick,
}: {
  label: string;
  pending: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="rounded-full"
      disabled={pending}
      onClick={onClick}
    >
      <Upload size={13} /> {pending ? "Uploading…" : label}
    </Button>
  );
}

/** Ordered process steps — title + description rows with add/remove. */
function ProcessEditor({
  steps,
  onChange,
  error,
}: {
  steps: ServiceStep[];
  onChange: (steps: ServiceStep[]) => void;
  error?: string;
}) {
  const setStep = (index: number, patch: Partial<ServiceStep>) =>
    onChange(
      steps.map((step, i) => (i === index ? { ...step, ...patch } : step))
    );

  return (
    <div>
      <div className="space-y-3">
        {steps.map((step, index) => (
          <div key={index} className="rounded-lg border border-border p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[11px] tracking-widest-plus uppercase text-muted-foreground">
                Step {index + 1}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 rounded-full px-2 text-destructive hover:border-destructive/40 hover:bg-destructive/10"
                onClick={() => onChange(steps.filter((_, i) => i !== index))}
                aria-label={`Remove step ${index + 1}`}
              >
                <Trash2 size={13} />
              </Button>
            </div>
            <div className="space-y-2">
              <Input
                value={step.title}
                onChange={(event) => setStep(index, { title: event.target.value })}
                placeholder="Consultation"
                aria-label={`Step ${index + 1} title`}
              />
              <Textarea
                rows={2}
                value={step.description}
                onChange={(event) =>
                  setStep(index, { description: event.target.value })
                }
                placeholder="What happens at this step…"
                aria-label={`Step ${index + 1} description`}
              />
            </div>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="rounded-full"
          onClick={() => onChange([...steps, { title: "", description: "" }])}
        >
          <Plus size={13} /> Add step
        </Button>
      </div>
      {error ? (
        <p className="mt-1 text-[11px] font-medium text-destructive">{error}</p>
      ) : null}
    </div>
  );
}

function DeleteServiceButton({
  pending,
  onDelete,
}: {
  pending: boolean;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="rounded-full text-destructive hover:border-destructive/40 hover:bg-destructive/10"
          disabled={pending}
        >
          <Trash2 size={13} /> {pending ? "Deleting…" : "Delete service"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this service?</AlertDialogTitle>
          <AlertDialogDescription>
            The category disappears from the admin and the live site — its pages,
            footer links and scenes. This can't be undone (you can re-add it with
            New service).
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={(event) => {
              // Keep the dialog open while the write is in flight.
              event.preventDefault();
              onDelete();
              setOpen(false);
            }}
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// --- Screen --------------------------------------------------

export default function Services() {
  const services = useServices();
  const save = useSaveService();
  const remove = useDeleteService();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<CmsService | null>(null);
  const [form, setForm] = useState<ServiceForm>(blankForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState<UploadField | null>(null);
  const [draft, setDraft] = useState<{ key: DraftKey; form: ServiceForm } | null>(
    null
  );
  const [draftRestored, setDraftRestored] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [initialJson, setInitialJson] = useState("");

  // Unsaved when the form differs from the moment it was opened.
  const dirty = JSON.stringify(form) !== initialJson;

  const posterInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  const update = (patch: Partial<ServiceForm>) =>
    setForm((current) => ({ ...current, ...patch }));

  // Uploads to the media bucket, then writes the public URL into the
  // field — pasted URLs and uploaded files save the same way.
  const handleUpload = async (field: UploadField, input: HTMLInputElement) => {
    const files = input.files;
    if (!files || files.length === 0) return;
    const folder = form.slug.trim() || "drafts";
    setUploading(field);
    try {
      const urls: string[] = [];
      for (const file of Array.from(files)) {
        urls.push(await uploadToMedia(file, "services", folder));
      }
      const first = urls[0];
      if (field === "poster" && first) update({ mediaPoster: first });
      if (field === "video" && first) update({ mediaVideo: first });
      toast.success("Uploaded.");
    } catch (err) {
      console.error("[admin] media upload failed", err);
      toast.error(
        err instanceof Error ? err.message : "Couldn't upload that file."
      );
    } finally {
      setUploading(null);
      input.value = "";
    }
  };

  const rows = useMemo(() => services.data ?? [], [services.data]);

  const counts = useMemo(
    () => ({
      all: rows.length,
      live: rows.filter((service) => service.published).length,
      draft: rows.filter((service) => !service.published).length,
    }),
    [rows]
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter((service) => {
      if (filter === "live" && !service.published) return false;
      if (filter === "draft" && service.published) return false;
      if (!query) return true;
      return (
        service.name.toLowerCase().includes(query) ||
        service.shortName.toLowerCase().includes(query) ||
        service.slug.toLowerCase().includes(query) ||
        service.tagline.toLowerCase().includes(query)
      );
    });
  }, [rows, search, filter]);

  // On create, only categories that don't exist yet are pickable —
  // the slug set is closed, so editing a duplicate can't happen.
  const slugOptions = useMemo(
    () =>
      editing
        ? SERVICE_OPTIONS
        : SERVICE_OPTIONS.filter(
            (option) => !rows.some((service) => service.slug === option.value)
          ),
    [editing, rows]
  );

  // Chips for categories the closed option list no longer knows still
  // render (and can be toggled off) — nothing silently drops.
  const filterOptions = usePortfolioFilters();
  const relatedOptions = useMemo(() => {
    const extras = form.related
      .filter(
        (value) =>
          !filterOptions.some((option) => option.value === value)
      )
      .map((value) => ({ value, label: value }));
    return [...filterOptions, ...extras];
  }, [form.related, filterOptions]);

  const toggleRelated = (value: string) =>
    update({
      related: form.related.includes(value)
        ? form.related.filter((item) => item !== value)
        : [...form.related, value],
    });

  const openCreate = () => {
    const restored = draft?.key === "create" ? draft.form : blankForm();
    setEditing(null);
    setForm(restored);
    setDraftRestored(draft?.key === "create");
    setErrors({});
    setInitialJson(JSON.stringify(restored));
    setSheetOpen(true);
  };

  const openEdit = (service: CmsService) => {
    const restored =
      draft?.key === service.id ? draft.form : formFromService(service);
    setEditing(service);
    setForm(restored);
    setDraftRestored(draft?.key === service.id);
    setErrors({});
    setInitialJson(JSON.stringify(restored));
    setSheetOpen(true);
  };

  // Throw a restored draft away and return to the saved (or blank) state.
  const startFresh = () => {
    const fresh = editing ? formFromService(editing) : blankForm();
    setForm(fresh);
    setErrors({});
    setDraft(null);
    setDraftRestored(false);
    setInitialJson(JSON.stringify(fresh));
  };

  // Closing the sheet: untouched → close; edited → ask first.
  const requestClose = () => {
    if (dirty) setConfirmClose(true);
    else setSheetOpen(false);
  };

  // "Close anyway": keep the typed form as a draft for next time.
  const closeKeepingDraft = () => {
    setDraft({ key: editing ? editing.id : "create", form });
    setConfirmClose(false);
    setSheetOpen(false);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const nextErrors: Record<string, string> = {};
    const name = form.name.trim();
    const shortName = form.shortName.trim();
    const tagline = form.tagline.trim();
    const description = form.description.trim();
    const whoItsFor = form.whoItsFor.trim();
    const sortOrder = Number(form.sortOrder);
    // Rows left blank entirely aren't steps — half-filled ones are errors.
    const steps = form.process.filter(
      (step) => step.title.trim() || step.description.trim()
    );

    if (!form.slug) nextErrors.slug = "Pick which category this is.";
    if (!name) nextErrors.name = "Give the service a name.";
    if (!shortName) nextErrors.shortName = "Add the short name used in tight spaces.";
    if (!tagline) nextErrors.tagline = "Add the one-line tagline.";
    if (!description) {
      nextErrors.description = "Write the description shown on the service page.";
    }
    if (!whoItsFor) nextErrors.whoItsFor = "Say who this service is for.";
    if (!form.icon) nextErrors.icon = "Pick an icon.";
    if (steps.length === 0) {
      nextErrors.process = "Add at least one process step.";
    } else if (steps.some((step) => !step.title.trim() || !step.description.trim())) {
      nextErrors.process = "Every step needs a title and a description.";
    }
    if (form.mediaPoster.trim() && !isUrl(form.mediaPoster)) {
      nextErrors.mediaPoster = "That doesn't look like a URL (https://…).";
    }
    if (form.mediaVideo.trim() && !isUrl(form.mediaVideo)) {
      nextErrors.mediaVideo = "That doesn't look like a URL (https://…).";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast.error("Check the highlighted fields.");
      return;
    }

    const payload: ServiceDraft = {
      ...(editing ? { id: editing.id } : {}),
      slug: form.slug,
      name,
      shortName,
      tagline,
      description,
      whoItsFor,
      included: lineList(form.included),
      deliverables: lineList(form.deliverables),
      subServices: lineList(form.subServices),
      process: steps.map((step) => ({
        title: step.title.trim(),
        description: step.description.trim(),
      })),
      startingPrice: form.startingPrice.trim() || null,
      relatedProjectCategories: [...form.related],
      icon: form.icon,
      mediaPoster: form.mediaPoster.trim() || null,
      mediaVideo: form.mediaVideo.trim() || null,
      mediaAlt: form.mediaAlt.trim() || null,
      sortOrder: Number.isInteger(sortOrder) ? sortOrder : 0,
      published: form.published,
    };

    save.mutate(payload, {
      onSuccess: () => {
        // Saved = this target's draft is spent; drafts for other targets stay.
        setDraft((current) =>
          current && current.key === (editing ? editing.id : "create")
            ? null
            : current
        );
        setSheetOpen(false);
        toast.success(editing ? "Service updated." : "Service created.");
      },
    });
  };

  const handleDelete = () => {
    if (!editing) return;
    remove.mutate(editing.id, {
      onSuccess: () => {
        setDraft((current) =>
          current && current.key === editing.id ? null : current
        );
        setSheetOpen(false);
        toast.success("Service deleted.");
      },
    });
  };

  const filters = [
    { status: "all", label: "All", count: counts.all },
    { status: "live", label: "Live", count: counts.live },
    { status: "draft", label: "Draft", count: counts.draft },
  ];

  const body = services.isPending ? (
    <ListSkeleton rows={5} />
  ) : services.isError ? (
    <ErrorPanel
      message={
        services.error instanceof Error
          ? services.error.message
          : "Couldn't load services."
      }
      onRetry={() => void services.refetch()}
    />
  ) : rows.length === 0 ? (
    <EmptyState
      title="No services in the CMS yet"
      hint="Run supabase/seed_services.sql once to load all six categories, or add one with New service."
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
              <TableHead>Service</TableHead>
              <TableHead className="hidden lg:table-cell">Tagline</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="hidden sm:table-cell">Sort</TableHead>
              <TableHead className="hidden lg:table-cell">Updated</TableHead>
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((service) => (
              <TableRow
                key={service.id}
                onClick={() => openEdit(service)}
                className="cursor-pointer"
              >
                <TableCell>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{service.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {service.shortName} · /{service.slug}
                    </p>
                  </div>
                </TableCell>
                <TableCell className="hidden max-w-56 truncate text-sm text-muted-foreground lg:table-cell">
                  {service.tagline}
                </TableCell>
                <TableCell>
                  <span
                    className={cn(
                      "inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px]",
                      service.published ? liveChip : draftChip
                    )}
                  >
                    {service.published ? "Live" : "Draft"}
                  </span>
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">
                  {service.sortOrder}
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                  {formatDateTime(service.updatedAt)}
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
        {filtered.map((service) => (
          <button
            key={service.id}
            type="button"
            onClick={() => openEdit(service)}
            className="w-full rounded-2xl border border-border bg-card p-4 text-left shadow-card"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{service.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {service.shortName}
                </p>
                <p className="mt-1 truncate text-[11px] text-muted-foreground">
                  /{service.slug}
                </p>
              </div>
              <span
                className={cn(
                  "inline-flex shrink-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px]",
                  service.published ? liveChip : draftChip
                )}
              >
                {service.published ? "Live" : "Draft"}
              </span>
            </div>
          </button>
        ))}
      </div>
    </>
  );

  return (
    <>
      <ListScreen
        overline="CMS · Source of truth"
        title="Services"
        description="The six service categories shown across the site — edit copy, order and media from here."
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search name, slug, tagline…"
        filters={filters}
        active={filter}
        onActive={(value) => setFilter(value as StatusFilter)}
      >
        <div className="mb-4 flex justify-end">
          <Button
            type="button"
            size="sm"
            className="rounded-full"
            onClick={openCreate}
            disabled={slugOptions.length === 0}
          >
            <Plus size={14} /> New service
          </Button>
        </div>
        {body}
      </ListScreen>

      {/* Create / edit */}
      <Sheet open={sheetOpen} onOpenChange={(openNow) => !openNow && requestClose()}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          <SheetHeader className="pr-8 text-left">
            <SheetTitle className="font-serif-display text-2xl">
              {editing ? editing.name : "New service"}
            </SheetTitle>
            <SheetDescription>
              {editing
                ? `Editing /services/${editing.slug}`
                : "Adds one of the six service categories."}
            </SheetDescription>
          </SheetHeader>

          {draftRestored ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/40 p-3">
              <p className="text-[11px] text-muted-foreground">
                Draft restored — your unsaved changes are back, exactly as you
                left them.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full"
                onClick={startFresh}
              >
                Start fresh
              </Button>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4 pb-8">
            {/* Hidden pickers — the Upload buttons below click these. */}
            <input
              ref={posterInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => void handleUpload("poster", event.target)}
            />
            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(event) => void handleUpload("video", event.target)}
            />

            <FormSection title="1 · Basics">
              <Field
                label="Category"
                hint={
                  editing
                    ? "Locked — the site looks services up by this address."
                    : "Only categories that don't exist yet can be added."
                }
                error={errors.slug}
              >
                <Select
                  value={form.slug}
                  onValueChange={(value) => update({ slug: value })}
                  disabled={Boolean(editing)}
                >
                  <SelectTrigger className="w-full" aria-label="Category">
                    <SelectValue placeholder="Choose the category…" />
                  </SelectTrigger>
                  <SelectContent>
                    {slugOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Name" error={errors.name}>
                <Input
                  value={form.name}
                  onChange={(event) => update({ name: event.target.value })}
                  placeholder="Media & Events"
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Short name" error={errors.shortName}>
                  <Input
                    value={form.shortName}
                    onChange={(event) => update({ shortName: event.target.value })}
                    placeholder="Media & Events"
                  />
                </Field>
                <Field label="Icon" error={errors.icon}>
                  <Select
                    value={form.icon}
                    onValueChange={(value) => update({ icon: value })}
                  >
                    <SelectTrigger className="w-full" aria-label="Icon">
                      <SelectValue placeholder="Choose an icon…" />
                    </SelectTrigger>
                    <SelectContent>
                      {SERVICE_ICON_OPTIONS.map((name) => (
                        <SelectItem key={name} value={name}>
                          {name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <Field label="Tagline" error={errors.tagline}>
                <Input
                  value={form.tagline}
                  onChange={(event) => update({ tagline: event.target.value })}
                  placeholder="Your moments, captured with intention."
                />
              </Field>
            </FormSection>

            <FormSection title="2 · Story">
              <Field
                label="Description"
                hint="The paragraph on the service page."
                error={errors.description}
              >
                <Textarea
                  rows={4}
                  value={form.description}
                  onChange={(event) => update({ description: event.target.value })}
                />
              </Field>
              <Field label="Who it's for" error={errors.whoItsFor}>
                <Textarea
                  rows={3}
                  value={form.whoItsFor}
                  onChange={(event) => update({ whoItsFor: event.target.value })}
                />
              </Field>
            </FormSection>

            <FormSection title="3 · What's included">
              <Field label="Included" hint="One per line.">
                <Textarea
                  rows={4}
                  value={form.included}
                  onChange={(event) => update({ included: event.target.value })}
                />
              </Field>
              <Field label="Deliverables" hint="One per line.">
                <Textarea
                  rows={3}
                  value={form.deliverables}
                  onChange={(event) => update({ deliverables: event.target.value })}
                />
              </Field>
              <Field
                label="Sub-services"
                hint="One per line — shown as the category's offer list."
              >
                <Textarea
                  rows={3}
                  value={form.subServices}
                  onChange={(event) => update({ subServices: event.target.value })}
                />
              </Field>
            </FormSection>

            <FormSection title="4 · Process">
              <ProcessEditor
                steps={form.process}
                onChange={(process) => update({ process })}
                error={errors.process}
              />
            </FormSection>

            <FormSection title="5 · Media override (optional)">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Poster image" error={errors.mediaPoster}>
                  <Input
                    value={form.mediaPoster}
                    onChange={(event) => update({ mediaPoster: event.target.value })}
                    placeholder="https://…/poster.jpg"
                  />
                  <div className="mt-2">
                    <UploadButton
                      label="Upload"
                      pending={uploading === "poster"}
                      onClick={() => posterInputRef.current?.click()}
                    />
                  </div>
                </Field>
                <Field label="Video file" error={errors.mediaVideo}>
                  <Input
                    value={form.mediaVideo}
                    onChange={(event) => update({ mediaVideo: event.target.value })}
                    placeholder="https://…/reel.mp4"
                  />
                  <div className="mt-2">
                    <UploadButton
                      label="Upload"
                      pending={uploading === "video"}
                      onClick={() => videoInputRef.current?.click()}
                    />
                  </div>
                </Field>
              </div>
              <Field label="Alt text">
                <Input
                  value={form.mediaAlt}
                  onChange={(event) => update({ mediaAlt: event.target.value })}
                  placeholder="Describe the visual"
                />
              </Field>
              <p className="text-[11px] text-muted-foreground">
                Leave blank to use the site's default visual for this category.
              </p>
            </FormSection>

            <FormSection title="6 · Classification">
              <Field
                label="Related portfolio filters"
                hint="Which chips link this service to projects."
              >
                <div className="flex flex-wrap gap-1.5">
                  {relatedOptions.map((option) => {
                    const active = form.related.includes(option.value);
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleRelated(option.value)}
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs transition-colors",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </Field>
              <Field label="Starting price" hint="Optional — shown on the service page.">
                <Input
                  value={form.startingPrice}
                  onChange={(event) => update({ startingPrice: event.target.value })}
                  placeholder="Contact for a quote"
                />
              </Field>
            </FormSection>

            <FormSection title="7 · Publishing">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium">
                    {form.published ? "Live" : "Draft"}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {form.published
                      ? "Visible on the public site."
                      : "Hidden from the public site."}
                  </p>
                </div>
                <Switch
                  checked={form.published}
                  onCheckedChange={(checked) => update({ published: checked })}
                  aria-label="Published"
                />
              </div>
              <Field
                label="Sort order"
                hint="Lower numbers appear first."
              >
                <Input
                  type="number"
                  value={form.sortOrder}
                  onChange={(event) => update({ sortOrder: event.target.value })}
                  className="sm:w-32"
                />
              </Field>
            </FormSection>

            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={save.isPending} className="rounded-full">
                {save.isPending
                  ? "Saving…"
                  : editing
                    ? "Save changes"
                    : "Create service"}
              </Button>
              {editing ? (
                <DeleteServiceButton
                  pending={remove.isPending}
                  onDelete={handleDelete}
                />
              ) : null}
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* Unsaved-changes guard — fires on X, Escape or outside-click. */}
      <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>You have unsaved changes</AlertDialogTitle>
            <AlertDialogDescription>
              Close anyway? Your text is kept as a draft and restored the next
              time you open this form — nothing is lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={closeKeepingDraft}>
              Close anyway
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
