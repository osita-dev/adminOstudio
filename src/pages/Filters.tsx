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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime } from "@/lib/format";
import {
  useDeleteFilter,
  useFilterRows,
  useSaveFilter,
  type CmsFilter,
  type FilterDraft,
} from "@/lib/content";

// ============================================================
// FILTERS (stage 20a) — the category chips above the portfolio
// grid: label, locked value, order. Structural UI (no published
// flag). Saves to public.portfolio_filters; the site and the
// project/service forms read the same rows.
// ============================================================

/** What a draft belongs to: the new-filter form, or one chip's id. */
type DraftKey = "create" | string;

interface FilterForm {
  label: string;
  value: string;
  sortOrder: string;
}

const blankForm = (): FilterForm => ({
  label: "",
  value: "",
  sortOrder: "0",
});

const formFromFilter = (filter: CmsFilter): FilterForm => ({
  label: filter.label,
  value: filter.value,
  sortOrder: String(filter.sortOrder),
});

const slugify = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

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

function DeleteFilterButton({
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
          <Trash2 size={13} /> {pending ? "Deleting…" : "Delete filter"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this filter?</AlertDialogTitle>
          <AlertDialogDescription>
            The chip disappears from the portfolio grid. Projects keep their
            category tags, but nothing filters to them anymore. This can't be
            undone (you can re-add it with New filter).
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

export default function Filters() {
  const filtersQuery = useFilterRows();
  const save = useSaveFilter();
  const remove = useDeleteFilter();

  const [search, setSearch] = useState("");

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<CmsFilter | null>(null);
  const [form, setForm] = useState<FilterForm>(blankForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<{ key: DraftKey; form: FilterForm } | null>(
    null
  );
  const [draftRestored, setDraftRestored] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [initialJson, setInitialJson] = useState("");

  // Unsaved when the form differs from the moment it was opened.
  const dirty = JSON.stringify(form) !== initialJson;

  const update = (patch: Partial<FilterForm>) =>
    setForm((current) => ({ ...current, ...patch }));

  const rows = useMemo(() => filtersQuery.data ?? [], [filtersQuery.data]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return rows;
    return rows.filter(
      (filter) =>
        filter.label.toLowerCase().includes(query) ||
        filter.value.toLowerCase().includes(query)
    );
  }, [rows, search]);

  const openCreate = () => {
    const restored = draft?.key === "create" ? draft.form : blankForm();
    setEditing(null);
    setForm(restored);
    setDraftRestored(draft?.key === "create");
    setErrors({});
    setInitialJson(JSON.stringify(restored));
    setSheetOpen(true);
  };

  const openEdit = (filter: CmsFilter) => {
    const restored = draft?.key === filter.id ? draft.form : formFromFilter(filter);
    setEditing(filter);
    setForm(restored);
    setDraftRestored(draft?.key === filter.id);
    setErrors({});
    setInitialJson(JSON.stringify(restored));
    setSheetOpen(true);
  };

  // Throw a restored draft away and return to the saved (or blank) state.
  const startFresh = () => {
    const fresh = editing ? formFromFilter(editing) : blankForm();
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
    const label = form.label.trim();
    // On create, the value auto-fills from the label until edited.
    const value = editing ? editing.value : form.value.trim() || slugify(label);
    const sortOrder = Number(form.sortOrder);

    if (!label) nextErrors.label = "Give the chip a label.";
    if (!value) {
      nextErrors.value = "Give the filter a value — projects match on it.";
    } else if (value === "all") {
      nextErrors.value = '"all" is reserved — the site pins that chip itself.';
    } else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) {
      nextErrors.value =
        "Use lowercase letters, numbers and hyphens only (no spaces).";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast.error("Check the highlighted fields.");
      return;
    }

    const payload: FilterDraft = {
      ...(editing ? { id: editing.id } : {}),
      value,
      label,
      sortOrder: Number.isInteger(sortOrder) ? sortOrder : 0,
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
        toast.success(editing ? "Filter updated." : "Filter added.");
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
        toast.success("Filter deleted.");
      },
    });
  };

  const body = filtersQuery.isPending ? (
    <ListSkeleton rows={5} />
  ) : filtersQuery.isError ? (
    <ErrorPanel
      message={
        filtersQuery.error instanceof Error
          ? filtersQuery.error.message
          : "Couldn't load filters."
      }
      onRetry={() => void filtersQuery.refetch()}
    />
  ) : rows.length === 0 ? (
    <EmptyState
      title="No filters in the CMS yet"
      hint="Run supabase/seed_filters.sql once to load the eight category chips, or add one with New filter."
    />
  ) : filtered.length === 0 ? (
    <EmptyState
      title="Nothing matches"
      hint="Try a different search term."
    />
  ) : (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-2xl border border-border bg-card shadow-card md:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Chip</TableHead>
              <TableHead className="hidden sm:table-cell">Value</TableHead>
              <TableHead className="hidden sm:table-cell">Sort</TableHead>
              <TableHead className="hidden lg:table-cell">Updated</TableHead>
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((filter) => (
              <TableRow
                key={filter.id}
                onClick={() => openEdit(filter)}
                className="cursor-pointer"
              >
                <TableCell className="font-medium">{filter.label}</TableCell>
                <TableCell className="hidden font-mono text-sm text-muted-foreground sm:table-cell">
                  {filter.value}
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">
                  {filter.sortOrder}
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                  {formatDateTime(filter.updatedAt)}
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
        {filtered.map((filter) => (
          <button
            key={filter.id}
            type="button"
            onClick={() => openEdit(filter)}
            className="w-full rounded-2xl border border-border bg-card p-4 text-left shadow-card"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{filter.label}</p>
                <p className="truncate font-mono text-xs text-muted-foreground">
                  {filter.value}
                </p>
              </div>
              <ChevronRight size={15} className="shrink-0 text-muted-foreground" />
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
        title="Filters"
        description="The category chips above the portfolio grid — add, rename and reorder from here."
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search label, value…"
        filters={[]}
        active="all"
        onActive={() => undefined}
      >
        <div className="mb-4 flex justify-end">
          <Button
            type="button"
            size="sm"
            className="rounded-full"
            onClick={openCreate}
          >
            <Plus size={14} /> New filter
          </Button>
        </div>
        {body}
      </ListScreen>

      {/* Create / edit */}
      <Sheet open={sheetOpen} onOpenChange={(openNow) => !openNow && requestClose()}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          <SheetHeader className="pr-8 text-left">
            <SheetTitle className="font-serif-display text-2xl">
              {editing ? editing.label : "New filter"}
            </SheetTitle>
            <SheetDescription>
              {editing
                ? `Editing the "${editing.label}" chip.`
                : "Adds one chip above the portfolio grid."}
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
            <FormSection title="1 · Chip">
              <Field label="Label" error={errors.label}>
                <Input
                  value={form.label}
                  onChange={(event) => {
                    const label = event.target.value;
                    update(
                      editing
                        ? { label }
                        : { label, value: form.value || slugify(label) }
                    );
                  }}
                  placeholder="Photography"
                />
              </Field>
              <Field
                label="Value"
                hint={
                  editing
                    ? "Locked — projects and services point at this value."
                    : "What projects match on — fills itself from the label."
                }
                error={errors.value}
              >
                <Input
                  value={editing ? editing.value : form.value}
                  onChange={(event) => update({ value: event.target.value })}
                  placeholder="photography"
                  disabled={Boolean(editing)}
                  className="font-mono"
                />
              </Field>
              <Field label="Sort order" hint="Lower numbers appear first.">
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
                    : "Create filter"}
              </Button>
              {editing ? (
                <DeleteFilterButton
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
