import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { ChevronRight, Plus, Trash2 } from "lucide-react";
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
import {
  FAQ_CATEGORY_OPTIONS,
  useDeleteFaq,
  useFaqs,
  useSaveFaq,
  type CmsFaq,
  type FaqDraft,
} from "@/lib/content";
import { cn } from "@/lib/utils";

// ============================================================
// FAQ (stage 19a) — the CMS screen for the questions on /faq:
// question, answer, category, order, publish. Same furniture as
// the other content screens (unsaved-changes draft guard). Saves
// to public.faq_items; the site reads the same rows, seed data
// is fallback only.
// ============================================================

type StatusFilter = "all" | "live" | "draft";

/** What a draft belongs to: the new-FAQ form, or one entry's id. */
type DraftKey = "create" | string;

interface FaqForm {
  question: string;
  answer: string;
  category: string;
  sortOrder: string;
  published: boolean;
}

const blankForm = (): FaqForm => ({
  question: "",
  answer: "",
  category: "",
  sortOrder: "0",
  published: true,
});

const formFromFaq = (item: CmsFaq): FaqForm => ({
  question: item.question,
  answer: item.answer,
  category: item.category,
  sortOrder: String(item.sortOrder),
  published: item.published,
});

const categoryLabel = (value: string): string =>
  FAQ_CATEGORY_OPTIONS.find((option) => option.value === value)?.label ?? value;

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

function DeleteFaqButton({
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
          <Trash2 size={13} /> {pending ? "Deleting…" : "Delete FAQ"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this FAQ?</AlertDialogTitle>
          <AlertDialogDescription>
            The question disappears from the FAQ page. This can't be undone
            (you can re-add it with New FAQ).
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

export default function Faq() {
  const faqs = useFaqs();
  const save = useSaveFaq();
  const remove = useDeleteFaq();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<CmsFaq | null>(null);
  const [form, setForm] = useState<FaqForm>(blankForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<{ key: DraftKey; form: FaqForm } | null>(
    null
  );
  const [draftRestored, setDraftRestored] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [initialJson, setInitialJson] = useState("");

  // Unsaved when the form differs from the moment it was opened.
  const dirty = JSON.stringify(form) !== initialJson;

  const update = (patch: Partial<FaqForm>) =>
    setForm((current) => ({ ...current, ...patch }));

  const rows = useMemo(() => faqs.data ?? [], [faqs.data]);

  const counts = useMemo(
    () => ({
      all: rows.length,
      live: rows.filter((item) => item.published).length,
      draft: rows.filter((item) => !item.published).length,
    }),
    [rows]
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter((item) => {
      if (filter === "live" && !item.published) return false;
      if (filter === "draft" && item.published) return false;
      if (!query) return true;
      return (
        item.question.toLowerCase().includes(query) ||
        item.answer.toLowerCase().includes(query)
      );
    });
  }, [rows, search, filter]);

  const openCreate = () => {
    const restored = draft?.key === "create" ? draft.form : blankForm();
    setEditing(null);
    setForm(restored);
    setDraftRestored(draft?.key === "create");
    setErrors({});
    setInitialJson(JSON.stringify(restored));
    setSheetOpen(true);
  };

  const openEdit = (item: CmsFaq) => {
    const restored = draft?.key === item.id ? draft.form : formFromFaq(item);
    setEditing(item);
    setForm(restored);
    setDraftRestored(draft?.key === item.id);
    setErrors({});
    setInitialJson(JSON.stringify(restored));
    setSheetOpen(true);
  };

  // Throw a restored draft away and return to the saved (or blank) state.
  const startFresh = () => {
    const fresh = editing ? formFromFaq(editing) : blankForm();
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
    const question = form.question.trim();
    const answer = form.answer.trim();
    const sortOrder = Number(form.sortOrder);

    if (!question) nextErrors.question = "Type the question.";
    if (!answer) nextErrors.answer = "Write the answer.";
    if (!form.category) nextErrors.category = "Pick a category.";

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast.error("Check the highlighted fields.");
      return;
    }

    const payload: FaqDraft = {
      ...(editing ? { id: editing.id } : {}),
      question,
      answer,
      category: form.category,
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
        toast.success(editing ? "FAQ updated." : "FAQ created.");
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
        toast.success("FAQ deleted.");
      },
    });
  };

  const filters = [
    { status: "all", label: "All", count: counts.all },
    { status: "live", label: "Live", count: counts.live },
    { status: "draft", label: "Draft", count: counts.draft },
  ];

  const body = faqs.isPending ? (
    <ListSkeleton rows={5} />
  ) : faqs.isError ? (
    <ErrorPanel
      message={
        faqs.error instanceof Error
          ? faqs.error.message
          : "Couldn't load FAQ entries."
      }
      onRetry={() => void faqs.refetch()}
    />
  ) : rows.length === 0 ? (
    <EmptyState
      title="No FAQ entries in the CMS yet"
      hint="Run supabase/seed_faq.sql once to load the 17 sample questions, or add one with New FAQ."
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
              <TableHead>Question</TableHead>
              <TableHead className="hidden lg:table-cell">Category</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="hidden sm:table-cell">Sort</TableHead>
              <TableHead className="hidden lg:table-cell">Updated</TableHead>
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((item) => (
              <TableRow
                key={item.id}
                onClick={() => openEdit(item)}
                className="cursor-pointer"
              >
                <TableCell>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{item.question}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {item.answer}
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
                    {categoryLabel(item.category)}
                  </span>
                </TableCell>
                <TableCell>
                  <span
                    className={cn(
                      "inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px]",
                      item.published ? liveChip : draftChip
                    )}
                  >
                    {item.published ? "Live" : "Draft"}
                  </span>
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">
                  {item.sortOrder}
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                  {formatDateTime(item.updatedAt)}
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
        {filtered.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => openEdit(item)}
            className="w-full rounded-2xl border border-border bg-card p-4 text-left shadow-card"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{item.question}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {categoryLabel(item.category)}
                </p>
              </div>
              <span
                className={cn(
                  "inline-flex shrink-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px]",
                  item.published ? liveChip : draftChip
                )}
              >
                {item.published ? "Live" : "Draft"}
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
        title="FAQ"
        description="The questions on /faq — write, reorder and publish from here."
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search question, answer…"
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
            <Plus size={14} /> New FAQ
          </Button>
        </div>
        {body}
      </ListScreen>

      {/* Create / edit */}
      <Sheet open={sheetOpen} onOpenChange={(openNow) => !openNow && requestClose()}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          <SheetHeader className="pr-8 text-left">
            <SheetTitle className="font-serif-display text-2xl">
              {editing ? editing.question : "New FAQ"}
            </SheetTitle>
            <SheetDescription>
              {editing
                ? "Editing this question on the FAQ page."
                : "Adds one question to the FAQ page."}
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
            <FormSection title="1 · Question & answer">
              <Field label="Question" error={errors.question}>
                <Input
                  value={form.question}
                  onChange={(event) => update({ question: event.target.value })}
                  placeholder="How do I book O Studio?"
                />
              </Field>
              <Field
                label="Answer"
                hint="Plain, honest wording — no invented prices or policy numbers."
                error={errors.answer}
              >
                <Textarea
                  rows={4}
                  value={form.answer}
                  onChange={(event) => update({ answer: event.target.value })}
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
                    {FAQ_CATEGORY_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </FormSection>

            <FormSection title="2 · Publishing">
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
                hint="Lower numbers appear first on the FAQ page."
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
                    : "Create FAQ"}
              </Button>
              {editing ? (
                <DeleteFaqButton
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
