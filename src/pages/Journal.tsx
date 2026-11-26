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
  JOURNAL_CATEGORY_OPTIONS,
  useDeleteJournal,
  useJournals,
  useSaveJournal,
  type CmsJournalPost,
  type JournalDraft,
} from "@/lib/content";
import { cn } from "@/lib/utils";

// ============================================================
// JOURNAL (stage 18a) — the CMS screen for the stories: title,
// category, cover, and the ordered paragraph body. Same
// furniture as Portfolio/Services (cover upload + unsaved-
// changes draft guard). Saves to public.journal_posts; the
// site reads the same rows, seed data is fallback only.
// ============================================================

type StatusFilter = "all" | "live" | "draft";

type UploadField = "cover";

/** What a draft belongs to: the new-post form, or one post's id. */
type DraftKey = "create" | string;

interface JournalForm {
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  postDate: string;
  readTime: string;
  coverImage: string;
  content: string;
  sortOrder: string;
  published: boolean;
}

const blankForm = (): JournalForm => ({
  slug: "",
  title: "",
  excerpt: "",
  category: "",
  postDate: new Date().toISOString().slice(0, 10),
  readTime: "4 min read",
  coverImage: "",
  content: "",
  sortOrder: "0",
  published: true,
});

const formFromPost = (post: CmsJournalPost): JournalForm => ({
  slug: post.slug,
  title: post.title,
  excerpt: post.excerpt,
  category: post.category,
  postDate: post.postDate,
  readTime: post.readTime,
  coverImage: post.coverImage,
  content: post.content.join("\n"),
  sortOrder: String(post.sortOrder),
  published: post.published,
});

const slugify = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** Tidy a pasted link: trim, add https://, unwrap Google's image-result page. */
const normalizeUrl = (value: string): string => {
  let v = value.trim();
  if (v.startsWith("//")) v = `https:${v}`;
  else if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
  // Google's "Copy link" can hand over the imgres page — pull out the real image.
  if (v.includes("google.com/imgres")) {
    try {
      const real = new URL(v).searchParams.get("imgurl");
      if (real) v = real;
    } catch {
      // Unparseable — keep the link as given.
    }
  }
  return v;
};

/** True when the (normalized) link really points at a file: http(s)://host.tld/… */
const isUrl = (value: string): boolean =>
  /^https?:\/\/[^\s]+\.[^\s]{2,}/i.test(value);

const lineList = (value: string): string[] =>
  value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

const categoryLabel = (value: string): string =>
  JOURNAL_CATEGORY_OPTIONS.find((option) => option.value === value)?.label ??
  value;

/** Fixed read-time choices (1–10 minutes) — pick, don't type. */
const READ_TIME_OPTIONS = Array.from({ length: 10 }, (_, i) => i + 1);

const liveChip = "border-emerald-500/40 bg-emerald-500/10 text-emerald-500";
const draftChip = "border-border bg-secondary text-muted-foreground";
const tagChip = "border-border bg-secondary text-muted-foreground";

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

function DeletePostButton({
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
          <Trash2 size={13} /> {pending ? "Deleting…" : "Delete post"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this post?</AlertDialogTitle>
          <AlertDialogDescription>
            The story disappears from the journal index, the homepage strip and
            its own page. This can't be undone (you can re-add it with New
            post).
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

export default function Journal() {
  const posts = useJournals();
  const save = useSaveJournal();
  const remove = useDeleteJournal();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<CmsJournalPost | null>(null);
  const [form, setForm] = useState<JournalForm>(blankForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState<UploadField | null>(null);
  const [coverBroken, setCoverBroken] = useState(false);
  const [draft, setDraft] = useState<{ key: DraftKey; form: JournalForm } | null>(
    null
  );
  const [draftRestored, setDraftRestored] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [initialJson, setInitialJson] = useState("");

  // Unsaved when the form differs from the moment it was opened.
  const dirty = JSON.stringify(form) !== initialJson;

  const coverInputRef = useRef<HTMLInputElement>(null);

  const update = (patch: Partial<JournalForm>) =>
    setForm((current) => ({ ...current, ...patch }));

  // Uploads to the media bucket, then writes the public URL into the
  // field — pasted URLs, pasted pictures and uploaded files all end
  // up saving the same way.
  const uploadFiles = async (field: UploadField, files: File[]) => {
    const folder =
      form.slug.trim() || slugify(form.title) || "drafts";
    setUploading(field);
    try {
      const urls: string[] = [];
      for (const file of files) {
        urls.push(await uploadToMedia(file, "journal", folder));
      }
      const first = urls[0];
      if (field === "cover" && first) {
        update({ coverImage: first });
        setCoverBroken(false);
      }
      toast.success("Uploaded.");
    } catch (err) {
      console.error("[admin] media upload failed", err);
      toast.error(
        err instanceof Error ? err.message : "Couldn't upload that file."
      );
    } finally {
      setUploading(null);
    }
  };

  const handleUpload = async (field: UploadField, input: HTMLInputElement) => {
    const files = input.files;
    if (!files || files.length === 0) return;
    await uploadFiles(field, Array.from(files));
    input.value = "";
  };

  const rows = useMemo(() => posts.data ?? [], [posts.data]);

  const counts = useMemo(
    () => ({
      all: rows.length,
      live: rows.filter((post) => post.published).length,
      draft: rows.filter((post) => !post.published).length,
    }),
    [rows]
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter((post) => {
      if (filter === "live" && !post.published) return false;
      if (filter === "draft" && post.published) return false;
      if (!query) return true;
      return (
        post.title.toLowerCase().includes(query) ||
        post.slug.toLowerCase().includes(query) ||
        post.excerpt.toLowerCase().includes(query)
      );
    });
  }, [rows, search, filter]);

  const openCreate = () => {
    const restored = draft?.key === "create" ? draft.form : blankForm();
    setEditing(null);
    setForm(restored);
    setDraftRestored(draft?.key === "create");
    setErrors({});
    setCoverBroken(false);
    setInitialJson(JSON.stringify(restored));
    setSheetOpen(true);
  };

  const openEdit = (post: CmsJournalPost) => {
    const restored = draft?.key === post.id ? draft.form : formFromPost(post);
    setEditing(post);
    setForm(restored);
    setDraftRestored(draft?.key === post.id);
    setErrors({});
    setCoverBroken(false);
    setInitialJson(JSON.stringify(restored));
    setSheetOpen(true);
  };

  // Throw a restored draft away and return to the saved (or blank) state.
  const startFresh = () => {
    const fresh = editing ? formFromPost(editing) : blankForm();
    setForm(fresh);
    setErrors({});
    setCoverBroken(false);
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
    const excerpt = form.excerpt.trim();
    const readTime = form.readTime.trim();
    const coverImage = form.coverImage.trim();
    const sortOrder = Number(form.sortOrder);
    // Blank lines separate nothing — each non-empty line is a paragraph.
    const paragraphs = lineList(form.content);
    // Slug falls back to a slugified title, exactly like Portfolio.
    const slug = form.slug.trim() || slugify(title);

    if (!title) nextErrors.title = "Give the post a title.";
    if (!slug) {
      nextErrors.slug = "Give the post a title, or type a slug.";
    } else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      nextErrors.slug =
        "Use lowercase letters, numbers and hyphens only (no spaces).";
    }
    if (!excerpt) nextErrors.excerpt = "Add the one-line summary.";
    if (!form.category) nextErrors.category = "Pick a category.";
    if (!form.postDate) {
      nextErrors.postDate = "Pick the article date.";
    } else if (
      !/^\d{4}-\d{2}-\d{2}$/.test(form.postDate) ||
      Number.isNaN(Date.parse(form.postDate))
    ) {
      nextErrors.postDate = "Use the date picker (YYYY-MM-DD).";
    }
    if (!readTime) nextErrors.readTime = "Pick the read time.";
    if (!coverImage) {
      nextErrors.coverImage = "Add a cover image (paste a URL or upload).";
    } else if (!isUrl(normalizeUrl(coverImage))) {
      nextErrors.coverImage = "That doesn't look like a link to an image.";
    } else if (coverBroken) {
      nextErrors.coverImage =
        "That link doesn't display as an image — use Upload, or copy the image address directly (not the page link).";
    }
    if (paragraphs.length === 0) {
      nextErrors.content = "Write at least one paragraph.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast.error("Check the highlighted fields.");
      return;
    }

    const payload: JournalDraft = {
      ...(editing ? { id: editing.id } : {}),
      slug,
      title,
      excerpt,
      category: form.category,
      postDate: form.postDate,
      readTime,
      coverImage: normalizeUrl(coverImage),
      content: paragraphs,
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
        toast.success(editing ? "Post updated." : "Post created.");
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
        toast.success("Post deleted.");
      },
    });
  };

  const filters = [
    { status: "all", label: "All", count: counts.all },
    { status: "live", label: "Live", count: counts.live },
    { status: "draft", label: "Draft", count: counts.draft },
  ];

  const body = posts.isPending ? (
    <ListSkeleton rows={5} />
  ) : posts.isError ? (
    <ErrorPanel
      message={
        posts.error instanceof Error
          ? posts.error.message
          : "Couldn't load journal posts."
      }
      onRetry={() => void posts.refetch()}
    />
  ) : rows.length === 0 ? (
    <EmptyState
      title="No posts in the CMS yet"
      hint="Run supabase/seed_journal.sql once to load the four sample stories, or add one with New post."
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
              <TableHead>Post</TableHead>
              <TableHead className="hidden lg:table-cell">Category</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="hidden lg:table-cell">Updated</TableHead>
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((post) => (
              <TableRow
                key={post.id}
                onClick={() => openEdit(post)}
                className="cursor-pointer"
              >
                <TableCell>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{post.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      /{post.slug}
                    </p>
                  </div>
                </TableCell>
                <TableCell className="hidden lg:table-cell">
                  <span
                    className={cn(
                      "inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px]",
                      tagChip
                    )}
                  >
                    {categoryLabel(post.category)}
                  </span>
                </TableCell>
                <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                  {post.postDate}
                </TableCell>
                <TableCell>
                  <span
                    className={cn(
                      "inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px]",
                      post.published ? liveChip : draftChip
                    )}
                  >
                    {post.published ? "Live" : "Draft"}
                  </span>
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                  {formatDateTime(post.updatedAt)}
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
        {filtered.map((post) => (
          <button
            key={post.id}
            type="button"
            onClick={() => openEdit(post)}
            className="w-full rounded-2xl border border-border bg-card p-4 text-left shadow-card"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{post.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {categoryLabel(post.category)} · {post.postDate}
                </p>
                <p className="mt-1 truncate text-[11px] text-muted-foreground">
                  /{post.slug}
                </p>
              </div>
              <span
                className={cn(
                  "inline-flex shrink-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px]",
                  post.published ? liveChip : draftChip
                )}
              >
                {post.published ? "Live" : "Draft"}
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
        title="Journal"
        description="Stories shown on /journal, the homepage strip and post pages — write, cover and publish from here."
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search title, slug, excerpt…"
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
          >
            <Plus size={14} /> New post
          </Button>
        </div>
        {body}
      </ListScreen>

      {/* Create / edit */}
      <Sheet open={sheetOpen} onOpenChange={(openNow) => !openNow && requestClose()}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          <SheetHeader className="pr-8 text-left">
            <SheetTitle className="font-serif-display text-2xl">
              {editing ? editing.title : "New post"}
            </SheetTitle>
            <SheetDescription>
              {editing
                ? `Editing /journal/${editing.slug}`
                : "Adds one story to the journal."}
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
            {/* Hidden picker — the Upload button below clicks this. */}
            <input
              ref={coverInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => void handleUpload("cover", event.target)}
            />

            <FormSection title="1 · Basics">
              <Field label="Title" error={errors.title}>
                <Input
                  value={form.title}
                  onChange={(event) => update({ title: event.target.value })}
                  placeholder="Behind the Scenes: The Adeyemi Wedding"
                />
              </Field>
              <Field
                label="Slug"
                hint="Leave blank to generate one from the title — the story's address is /journal/…"
                error={errors.slug}
              >
                <Input
                  value={form.slug}
                  onChange={(event) => update({ slug: event.target.value })}
                  placeholder="behind-the-adeyemi-wedding"
                />
              </Field>
              <Field label="Category" error={errors.category}>
                <Select
                  value={form.category}
                  onValueChange={(value) => update({ category: value })}
                >
                  <SelectTrigger className="w-full" aria-label="Category">
                    <SelectValue placeholder="Choose the category…" />
                  </SelectTrigger>
                  <SelectContent>
                    {JOURNAL_CATEGORY_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </FormSection>

            <FormSection title="2 · Details">
              <Field
                label="Excerpt"
                hint="The one-line summary on cards and in search results."
                error={errors.excerpt}
              >
                <Textarea
                  rows={2}
                  value={form.excerpt}
                  onChange={(event) => update({ excerpt: event.target.value })}
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Article date" error={errors.postDate}>
                  <Input
                    type="date"
                    value={form.postDate}
                    onChange={(event) => update({ postDate: event.target.value })}
                  />
                </Field>
                <Field
                  label="Read time"
                  hint="Shown on cards as e.g. “4 min read”."
                  error={errors.readTime}
                >
                  <Select
                    value={form.readTime}
                    onValueChange={(value) => update({ readTime: value })}
                  >
                    <SelectTrigger className="w-full" aria-label="Read time">
                      <SelectValue placeholder="Choose read time…" />
                    </SelectTrigger>
                    <SelectContent>
                      {READ_TIME_OPTIONS.map((minutes) => (
                        <SelectItem
                          key={minutes}
                          value={`${minutes} min read`}
                        >
                          {minutes} min read
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
            </FormSection>

            <FormSection title="3 · Cover image">
              <Field
                label="Cover"
                hint="Paste a copied picture (it uploads itself), paste an image link (right-click a picture online → Copy image address), or use Upload."
                error={errors.coverImage}
              >
                <Input
                  value={form.coverImage}
                  onChange={(event) => {
                    update({ coverImage: event.target.value });
                    setCoverBroken(false);
                  }}
                  onPaste={(event) => {
                    // Google's "Copy image" puts the picture itself on the
                    // clipboard — there is no text to paste — so take the
                    // picture and upload it instead.
                    const items = Array.from(event.clipboardData?.items ?? []);
                    const picture = items.find((item) =>
                      item.type.startsWith("image/")
                    );
                    const file = picture?.getAsFile();
                    if (!file) return;
                    event.preventDefault();
                    void uploadFiles("cover", [file]);
                  }}
                  placeholder="https://…/cover.jpg"
                />
                <div className="mt-2">
                  <UploadButton
                    label="Upload"
                    pending={uploading === "cover"}
                    onClick={() => coverInputRef.current?.click()}
                  />
                </div>
                {form.coverImage.trim() ? (
                  coverBroken ? (
                    <p className="mt-2 text-[11px] font-medium text-destructive">
                      This link doesn't display as an image — the site won't
                      show it either. Use Upload, or copy the image address
                      directly (not the page link).
                    </p>
                  ) : (
                    <img
                      src={normalizeUrl(form.coverImage)}
                      alt=""
                      className="mt-2 h-24 w-36 rounded-lg border border-border object-cover"
                      onError={() => setCoverBroken(true)}
                    />
                  )
                ) : null}
              </Field>
            </FormSection>

            <FormSection title="4 · Content">
              <Field
                label="Body"
                hint="One paragraph per line — blank lines are ignored."
                error={errors.content}
              >
                <Textarea
                  rows={10}
                  value={form.content}
                  onChange={(event) => update({ content: event.target.value })}
                  placeholder={"First paragraph…\nSecond paragraph…"}
                />
              </Field>
            </FormSection>

            <FormSection title="5 · Publishing">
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
                hint="Lower numbers appear first; posts sharing a number fall back to newest date."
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
                    : "Create post"}
              </Button>
              {editing ? (
                <DeletePostButton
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
