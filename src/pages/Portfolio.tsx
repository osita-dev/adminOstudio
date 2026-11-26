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
  SERVICE_OPTIONS,
  useDeleteProject,
  usePortfolioFilters,
  useProjects,
  useSaveProject,
  type PortfolioProject,
  type ProjectDraft,
} from "@/lib/content";
import { cn } from "@/lib/utils";

// ============================================================
// PORTFOLIO (stage 15 / 15b / 15c) — the CMS screen: list,
// create, edit and delete projects, with file uploads to the
// media bucket and an unsaved-changes guard that keeps typed
// text as a draft. Saves to public.projects — the site reads
// the same rows, so everything here is live everywhere.
// ============================================================

type StatusFilter = "all" | "live" | "draft";

type UploadField = "cover" | "gallery" | "poster" | "video";

/** What a draft belongs to: the new-project form, or one project's id. */
type DraftKey = "create" | string;

interface ProjectForm {
  slug: string;
  title: string;
  client: string;
  year: string;
  serviceCategory: string;
  categories: string[];
  description: string;
  coverImage: string;
  gallery: string;
  deliverables: string;
  results: string;
  behindTheScenes: string;
  testimonialQuote: string;
  testimonialAuthor: string;
  testimonialRole: string;
  mediaPoster: string;
  mediaVideo: string;
  mediaAlt: string;
  sortOrder: string;
  published: boolean;
}

const blankForm = (): ProjectForm => ({
  slug: "",
  title: "",
  client: "",
  year: String(new Date().getFullYear()),
  serviceCategory: "",
  categories: [],
  description: "",
  coverImage: "",
  gallery: "",
  deliverables: "",
  results: "",
  behindTheScenes: "",
  testimonialQuote: "",
  testimonialAuthor: "",
  testimonialRole: "",
  mediaPoster: "",
  mediaVideo: "",
  mediaAlt: "",
  sortOrder: "0",
  published: true,
});

const formFromProject = (project: PortfolioProject): ProjectForm => ({
  slug: project.slug,
  title: project.title,
  client: project.client,
  year: String(project.year),
  serviceCategory: project.serviceCategory,
  categories: [...project.categories],
  description: project.description,
  coverImage: project.coverImage,
  gallery: project.gallery.join("\n"),
  deliverables: project.deliverables.join("\n"),
  results: project.results ?? "",
  behindTheScenes: project.behindTheScenes ?? "",
  testimonialQuote: project.testimonial?.quote ?? "",
  testimonialAuthor: project.testimonial?.author ?? "",
  testimonialRole: project.testimonial?.role ?? "",
  mediaPoster: project.media?.poster ?? "",
  mediaVideo: project.media?.video ?? "",
  mediaAlt: project.media?.alt ?? "",
  sortOrder: String(project.sortOrder),
  published: project.published,
});

const slugify = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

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

function DeleteProjectButton({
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
          <Trash2 size={13} /> {pending ? "Deleting…" : "Delete project"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this project?</AlertDialogTitle>
          <AlertDialogDescription>
            It will be removed permanently from the admin and the live site — this
            can't be undone.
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

export default function Portfolio() {
  const projects = useProjects();
  const save = useSaveProject();
  const remove = useDeleteProject();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<PortfolioProject | null>(null);
  const [form, setForm] = useState<ProjectForm>(blankForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState<UploadField | null>(null);
  const [draft, setDraft] = useState<{ key: DraftKey; form: ProjectForm } | null>(
    null
  );
  const [draftRestored, setDraftRestored] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [initialJson, setInitialJson] = useState("");

  // Unsaved when the form differs from the moment it was opened.
  const dirty = JSON.stringify(form) !== initialJson;

  const coverInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const posterInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  const update = (patch: Partial<ProjectForm>) =>
    setForm((current) => ({ ...current, ...patch }));

  // Uploads to the media bucket, then writes the public URL into the
  // field — the form saves the same way whether the URL was pasted or
  // uploaded, so both paths stay one code path downstream.
  const handleUpload = async (field: UploadField, input: HTMLInputElement) => {
    const files = input.files;
    if (!files || files.length === 0) return;
    const folder = form.slug.trim() || slugify(form.title) || "drafts";
    setUploading(field);
    try {
      const urls: string[] = [];
      for (const file of Array.from(files)) {
        urls.push(await uploadToMedia(file, "projects", folder));
      }
      const first = urls[0];
      if (field === "gallery") {
        setForm((current) => ({
          ...current,
          gallery: [...lineList(current.gallery), ...urls].join("\n"),
        }));
      } else if (field === "cover" && first) {
        update({ coverImage: first });
      } else if (field === "poster" && first) {
        update({ mediaPoster: first });
      } else if (field === "video" && first) {
        update({ mediaVideo: first });
      }
      toast.success(urls.length > 1 ? `${urls.length} files uploaded.` : "Uploaded.");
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

  const rows = useMemo(() => projects.data ?? [], [projects.data]);

  const counts = useMemo(
    () => ({
      all: rows.length,
      live: rows.filter((project) => project.published).length,
      draft: rows.filter((project) => !project.published).length,
    }),
    [rows]
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter((project) => {
      if (filter === "live" && !project.published) return false;
      if (filter === "draft" && project.published) return false;
      if (!query) return true;
      return (
        project.title.toLowerCase().includes(query) ||
        project.client.toLowerCase().includes(query) ||
        project.slug.toLowerCase().includes(query)
      );
    });
  }, [rows, search, filter]);

  // Categories on the project that no longer have a chip option
  // still render (and can be toggled off) — nothing silently drops.
  const filterOptions = usePortfolioFilters();
  const chipOptions = useMemo(() => {
    const extras = form.categories
      .filter(
        (value) =>
          !filterOptions.some((option) => option.value === value)
      )
      .map((value) => ({ value, label: value }));
    return [...filterOptions, ...extras];
  }, [form.categories, filterOptions]);

  const toggleCategory = (value: string) =>
    update({
      categories: form.categories.includes(value)
        ? form.categories.filter((item) => item !== value)
        : [...form.categories, value],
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

  const openEdit = (project: PortfolioProject) => {
    const restored =
      draft?.key === project.id ? draft.form : formFromProject(project);
    setEditing(project);
    setForm(restored);
    setDraftRestored(draft?.key === project.id);
    setErrors({});
    setInitialJson(JSON.stringify(restored));
    setSheetOpen(true);
  };

  // Throw a restored draft away and return to the saved (or blank) state.
  const startFresh = () => {
    const fresh = editing ? formFromProject(editing) : blankForm();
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
    const title = form.title.trim();
    const slug = form.slug.trim() || slugify(title);
    const year = Number(form.year);
    const sortOrder = Number(form.sortOrder);
    const gallery = lineList(form.gallery);

    if (!title) nextErrors.title = "Give the project a title.";
    if (!form.client.trim()) nextErrors.client = "Who was the client?";
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      nextErrors.slug =
        "Lowercase letters, numbers and hyphens only — or leave blank to generate from the title.";
    }
    if (!Number.isInteger(year) || year < 1900 || year > 2100) {
      nextErrors.year = "Enter a real year, e.g. 2025.";
    }
    if (!form.serviceCategory) {
      nextErrors.serviceCategory = "Pick the service this project belongs to.";
    }
    if (!form.description.trim()) {
      nextErrors.description = "Write the short description shown on the project page.";
    }
    if (!form.coverImage.trim()) {
      nextErrors.coverImage = "Paste the cover image URL.";
    } else if (!isUrl(form.coverImage)) {
      nextErrors.coverImage = "That doesn't look like a URL (https://…).";
    }
    const badLine = gallery.findIndex((url) => !isUrl(url));
    if (badLine >= 0) {
      nextErrors.gallery = `Line ${badLine + 1} isn't a valid image URL.`;
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast.error("Check the highlighted fields.");
      return;
    }

    const payload: ProjectDraft = {
      ...(editing ? { id: editing.id } : {}),
      slug,
      title,
      client: form.client.trim(),
      year,
      categories: [...form.categories],
      serviceCategory: form.serviceCategory,
      description: form.description.trim(),
      coverImage: form.coverImage.trim(),
      gallery,
      deliverables: lineList(form.deliverables),
      results: form.results.trim() || null,
      behindTheScenes: form.behindTheScenes.trim() || null,
      testimonialQuote: form.testimonialQuote.trim() || null,
      testimonialAuthor: form.testimonialAuthor.trim() || null,
      testimonialRole: form.testimonialRole.trim() || null,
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
        toast.success(editing ? "Project updated." : "Project created.");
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
        toast.success("Project deleted.");
      },
    });
  };

  const filters = [
    { status: "all", label: "All", count: counts.all },
    { status: "live", label: "Live", count: counts.live },
    { status: "draft", label: "Draft", count: counts.draft },
  ];

  const serviceLabel = (value: string): string =>
    SERVICE_OPTIONS.find((option) => option.value === value)?.label ?? value;

  const body = projects.isPending ? (
    <ListSkeleton rows={5} />
  ) : projects.isError ? (
    <ErrorPanel
      message={
        projects.error instanceof Error
          ? projects.error.message
          : "Couldn't load projects."
      }
      onRetry={() => void projects.refetch()}
    />
  ) : rows.length === 0 ? (
    <EmptyState
      title="No projects yet"
      hint="Use New project to add your first piece — it saves straight to the site's content table."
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
              <TableHead>Project</TableHead>
              <TableHead className="hidden lg:table-cell">Service</TableHead>
              <TableHead>Year</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="hidden sm:table-cell">Updated</TableHead>
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((project) => (
              <TableRow
                key={project.id}
                onClick={() => openEdit(project)}
                className="cursor-pointer"
              >
                <TableCell>
                  <div className="flex items-center gap-3">
                    <img
                      src={project.coverImage}
                      alt=""
                      loading="lazy"
                      className="h-10 w-14 shrink-0 rounded-md border border-border object-cover"
                      onError={(event) => {
                        event.currentTarget.style.visibility = "hidden";
                      }}
                    />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{project.title}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {project.client} · /{project.slug}
                      </p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                  {serviceLabel(project.serviceCategory)}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {project.year}
                </TableCell>
                <TableCell>
                  <span
                    className={cn(
                      "inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px]",
                      project.published ? liveChip : draftChip
                    )}
                  >
                    {project.published ? "Live" : "Draft"}
                  </span>
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">
                  {formatDateTime(project.updatedAt)}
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
        {filtered.map((project) => (
          <button
            key={project.id}
            type="button"
            onClick={() => openEdit(project)}
            className="w-full rounded-2xl border border-border bg-card p-4 text-left shadow-card"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 gap-3">
                <img
                  src={project.coverImage}
                  alt=""
                  loading="lazy"
                  className="h-12 w-16 shrink-0 rounded-md border border-border object-cover"
                  onError={(event) => {
                    event.currentTarget.style.visibility = "hidden";
                  }}
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{project.title}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {project.client} · {project.year}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-muted-foreground">
                    /{project.slug}
                  </p>
                </div>
              </div>
              <span
                className={cn(
                  "inline-flex shrink-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px]",
                  project.published ? liveChip : draftChip
                )}
              >
                {project.published ? "Live" : "Draft"}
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
        title="Portfolio"
        description="Projects shown on the live site — create, edit and delete from here."
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search title, client, slug…"
        filters={filters}
        active={filter}
        onActive={(value) => setFilter(value as StatusFilter)}
      >
        <div className="mb-4 flex justify-end">
          <Button type="button" size="sm" className="rounded-full" onClick={openCreate}>
            <Plus size={14} /> New project
          </Button>
        </div>
        {body}
      </ListScreen>

      {/* Create / edit */}
      <Sheet open={sheetOpen} onOpenChange={(openNow) => !openNow && requestClose()}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          <SheetHeader className="pr-8 text-left">
            <SheetTitle className="font-serif-display text-2xl">
              {editing ? editing.title : "New project"}
            </SheetTitle>
            <SheetDescription>
              {editing
                ? `Editing /${editing.slug}`
                : "Adds a project to the site's portfolio."}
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
              ref={coverInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => void handleUpload("cover", event.target)}
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(event) => void handleUpload("gallery", event.target)}
            />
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
              <Field label="Title" error={errors.title}>
                <Input
                  value={form.title}
                  onChange={(event) => update({ title: event.target.value })}
                  placeholder="The Adeyemi Wedding"
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Client" error={errors.client}>
                  <Input
                    value={form.client}
                    onChange={(event) => update({ client: event.target.value })}
                    placeholder="Adeyemi Family"
                  />
                </Field>
                <Field label="Year" error={errors.year}>
                  <Input
                    type="number"
                    value={form.year}
                    onChange={(event) => update({ year: event.target.value })}
                  />
                </Field>
              </div>
              <Field
                label="Slug"
                hint="The URL: /portfolio/… — leave blank to generate from the title."
                error={errors.slug}
              >
                <Input
                  value={form.slug}
                  onChange={(event) => update({ slug: event.target.value })}
                  placeholder="adeyemi-wedding"
                />
              </Field>
            </FormSection>

            <FormSection title="2 · Classification">
              <Field label="Service" error={errors.serviceCategory}>
                <Select
                  value={form.serviceCategory}
                  onValueChange={(value) => update({ serviceCategory: value })}
                >
                  <SelectTrigger className="w-full" aria-label="Service">
                    <SelectValue placeholder="Choose the service…" />
                  </SelectTrigger>
                  <SelectContent>
                    {SERVICE_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field
                label="Portfolio filters"
                hint="Which chips show this project on /portfolio."
              >
                <div className="flex flex-wrap gap-1.5">
                  {chipOptions.map((option) => {
                    const active = form.categories.includes(option.value);
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleCategory(option.value)}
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
            </FormSection>

            <FormSection title="3 · Story">
              <Field
                label="Description"
                hint="The short intro on the project page and card."
                error={errors.description}
              >
                <Textarea
                  rows={3}
                  value={form.description}
                  onChange={(event) => update({ description: event.target.value })}
                />
              </Field>
              <Field
                label="Results"
                hint="Optional — outcomes, numbers, wins."
              >
                <Textarea
                  rows={2}
                  value={form.results}
                  onChange={(event) => update({ results: event.target.value })}
                />
              </Field>
              <Field
                label="Behind the scenes"
                hint="Optional — the story of the shoot."
              >
                <Textarea
                  rows={3}
                  value={form.behindTheScenes}
                  onChange={(event) => update({ behindTheScenes: event.target.value })}
                />
              </Field>
            </FormSection>

            <FormSection title="4 · Media">
              <Field label="Cover image" error={errors.coverImage}>
                <Input
                  value={form.coverImage}
                  onChange={(event) => update({ coverImage: event.target.value })}
                  placeholder="https://…/cover.jpg"
                />
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <UploadButton
                    label="Upload image"
                    pending={uploading === "cover"}
                    onClick={() => coverInputRef.current?.click()}
                  />
                  <span className="text-[11px] text-muted-foreground">
                    …or paste any image URL
                  </span>
                </div>
                {form.coverImage ? (
                  <img
                    key={form.coverImage}
                    src={form.coverImage}
                    alt=""
                    className="mt-2 h-20 w-28 rounded-md border border-border object-cover"
                    onError={(event) => {
                      event.currentTarget.style.visibility = "hidden";
                    }}
                  />
                ) : null}
              </Field>
              <Field
                label="Gallery"
                hint="Shown in order in the story lightbox — upload files or paste URLs, one per line."
                error={errors.gallery}
              >
                <Textarea
                  rows={4}
                  value={form.gallery}
                  onChange={(event) => update({ gallery: event.target.value })}
                  placeholder={"https://…/1.jpg\nhttps://…/2.jpg"}
                />
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <UploadButton
                    label="Add photos"
                    pending={uploading === "gallery"}
                    onClick={() => galleryInputRef.current?.click()}
                  />
                  <span className="text-[11px] text-muted-foreground">
                    {lineList(form.gallery).length} image(s) in the gallery
                  </span>
                </div>
              </Field>
              <Field
                label="Deliverables"
                hint="One per line — e.g. Highlight film, Full gallery."
              >
                <Textarea
                  rows={3}
                  value={form.deliverables}
                  onChange={(event) => update({ deliverables: event.target.value })}
                />
              </Field>
            </FormSection>

            <FormSection title="5 · Media override (optional)">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Poster image">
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
                <Field label="Video file">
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
                Leave blank to use the cover image as the project's visual everywhere.
              </p>
            </FormSection>

            <FormSection title="6 · Testimonial (optional)">
              <Field label="Quote">
                <Textarea
                  rows={2}
                  value={form.testimonialQuote}
                  onChange={(event) => update({ testimonialQuote: event.target.value })}
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Author">
                  <Input
                    value={form.testimonialAuthor}
                    onChange={(event) =>
                      update({ testimonialAuthor: event.target.value })
                    }
                  />
                </Field>
                <Field label="Role">
                  <Input
                    value={form.testimonialRole}
                    onChange={(event) => update({ testimonialRole: event.target.value })}
                  />
                </Field>
              </div>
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
                hint="Lower numbers appear first; ties break newest-first."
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
                    : "Create project"}
              </Button>
              {editing ? (
                <DeleteProjectButton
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
