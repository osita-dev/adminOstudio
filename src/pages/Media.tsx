import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronRight,
  Copy,
  File as FileIcon,
  FolderOpen,
  Trash2,
  Upload,
} from "lucide-react";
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
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { contentKeys } from "@/lib/content";
import {
  listMedia,
  mediaPublicUrl,
  removeMedia,
  uploadToMedia,
  type MediaEntry,
} from "@/lib/storage";

// ============================================================
// MEDIA (stage 19c) — a browser for the public `media` bucket:
// drill from sections → slug folders → files, preview images,
// copy the public URL, delete strays. The folder tree is the
// same one the content uploads write into.
// ============================================================

const formatSize = (bytes: number): string => {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const isImageFile = (file: MediaEntry): boolean =>
  file.mimetype.startsWith("image/") ||
  /\.(jpe?g|png|gif|webp|avif|svg)$/i.test(file.name);

// Web-safe video types only — browsers can't preview .mov, so those keep
// the plain file icon instead of a black box.
const isVideoFile = (file: MediaEntry): boolean =>
  /^video\/(mp4|webm|ogg|x-m4v)$/i.test(file.mimetype) ||
  /\.(mp4|webm|ogv|m4v)$/i.test(file.name);

export default function Media() {
  const queryClient = useQueryClient();

  const [path, setPath] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [deleting, setDeleting] = useState<MediaEntry | null>(null);

  const folderKey = path.join("/");

  const listing = useQuery({
    queryKey: [...contentKeys.media, folderKey],
    queryFn: () => listMedia(folderKey),
  });

  const remove = useMutation({
    mutationFn: removeMedia,
    onSuccess: () => {
      toast.success("File deleted.");
      setDeleting(null);
      void queryClient.invalidateQueries({
        queryKey: [...contentKeys.media, folderKey],
      });
    },
    onError: (error) => {
      console.error("[admin] media delete failed", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't delete that file — check your connection and retry."
      );
    },
  });

  const entries = useMemo(() => listing.data ?? [], [listing.data]);

  const query = search.trim().toLowerCase();
  const folders = entries.filter(
    (entry) =>
      entry.isFolder && (!query || entry.name.toLowerCase().includes(query))
  );
  const files = entries.filter(
    (entry) =>
      !entry.isFolder && (!query || entry.name.toLowerCase().includes(query))
  );

  const copyUrl = async (file: MediaEntry) => {
    try {
      await navigator.clipboard.writeText(mediaPublicUrl(file.path));
      toast.success("URL copied.");
    } catch {
      toast.error("Couldn't copy — your browser blocked clipboard access.");
    }
  };

  // --- Uploading straight from this page (stage 25) -------------
  // Same bucket and path rule as the content forms:
  // media/<section>/<folder>/<timestamp>-<file>. Inside a section folder
  // the files land next to that section's slug folders.
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || uploading) return;
    const picked = Array.from(fileList);
    const section = path[0] ?? "misc";
    const folder = path.length > 1 ? path.slice(1).join(" ") : "drafts";
    setUploading(true);
    try {
      for (const file of picked) {
        await uploadToMedia(file, section, folder);
      }
      toast.success(
        picked.length === 1
          ? `"${picked[0].name}" uploaded.`
          : `${picked.length} files uploaded.`
      );
      void queryClient.invalidateQueries({
        queryKey: [...contentKeys.media, folderKey],
      });
    } catch (error) {
      console.error("[admin] media upload failed", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't upload — check your connection and retry."
      );
    } finally {
      setUploading(false);
      // Allow re-picking the same file after a failed attempt.
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const body = listing.isPending ? (
    <ListSkeleton rows={4} />
  ) : listing.isError ? (
    <ErrorPanel
      message={
        listing.error instanceof Error
          ? listing.error.message
          : "Couldn't read this folder."
      }
      onRetry={() => void listing.refetch()}
    />
  ) : entries.length === 0 ? (
    <EmptyState
      title={path.length === 0 ? "Nothing uploaded yet" : "This folder is empty"}
      hint={
        path.length === 0
          ? "Upload pictures or videos right here, or from the content forms (portfolio, services, journal) — everything lands in this bucket."
          : "Files uploaded for this entry will show up here."
      }
    />
  ) : folders.length === 0 && files.length === 0 ? (
    <EmptyState
      title="Nothing matches"
      hint="Try a different search term."
    />
  ) : (
    <div className="space-y-6">
      {folders.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {folders.map((folder) => (
            <button
              key={folder.path}
              type="button"
              onClick={() => setPath([...path, folder.name])}
              className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 text-left shadow-card transition-colors hover:border-primary/40"
            >
              <FolderOpen size={20} className="shrink-0 text-primary" />
              <span className="truncate text-sm font-medium">{folder.name}</span>
            </button>
          ))}
        </div>
      ) : null}

      {files.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {files.map((file) => (
            <div
              key={file.path}
              className="rounded-2xl border border-border bg-card p-3 shadow-card"
            >
              {isImageFile(file) ? (
                <img
                  src={mediaPublicUrl(file.path)}
                  alt=""
                  loading="lazy"
                  className="h-32 w-full rounded-lg border border-border object-cover"
                />
              ) : isVideoFile(file) ? (
                <video
                  src={mediaPublicUrl(file.path)}
                  muted
                  playsInline
                  preload="metadata"
                  className="h-32 w-full rounded-lg border border-border object-cover"
                />
              ) : (
                <div className="flex h-32 w-full items-center justify-center rounded-lg border border-border bg-secondary/40">
                  <FileIcon size={28} className="text-muted-foreground" />
                </div>
              )}
              <p className="mt-2 truncate text-xs font-medium" title={file.name}>
                {file.name}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {[formatSize(file.size), file.mimetype]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={() => void copyUrl(file)}
                >
                  <Copy size={13} /> Copy URL
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full text-destructive hover:border-destructive/40 hover:bg-destructive/10"
                  onClick={() => setDeleting(file)}
                  aria-label={`Delete ${file.name}`}
                >
                  <Trash2 size={13} />
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );

  return (
    <>
      <ListScreen
        overline="CMS · Source of truth"
        title="Media"
        description="Upload pictures and videos, browse every file in its media/ folder, copy a URL, or clear out strays."
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search this folder…"
        filters={[]}
        active="all"
        onActive={() => undefined}
      >
        {/* Breadcrumb: media / section / slug — click to go up.
            The upload button sits on the same row: pictures and videos
            land in the folder you're currently browsing. */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <nav
            aria-label="Folder path"
            className="flex flex-wrap items-center gap-1 text-sm"
          >
          <button
            type="button"
            onClick={() => setPath([])}
            className={
              path.length === 0
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }
          >
            media
          </button>
          {path.map((segment, index) => (
            <span key={`${segment}-${index}`} className="flex items-center gap-1">
              <ChevronRight size={13} className="text-muted-foreground" />
              <button
                type="button"
                onClick={() => setPath(path.slice(0, index + 1))}
                className={
                  index === path.length - 1
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }
              >
                {segment}
              </button>
            </span>
          ))}
          </nav>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,video/*"
            className="hidden"
            onChange={(event) => void handleUpload(event.target.files)}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={13} />
            {uploading ? "Uploading…" : "Upload"}
          </Button>
        </div>

        {body}
      </ListScreen>

      {/* Delete one file — warns that live content may point at it. */}
      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this file?</AlertDialogTitle>
            <AlertDialogDescription>
              "{deleting?.name}" is removed permanently — this can't be undone.
              If a project, service or post still points at it, that image
              will break on the site.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                // Keep the dialog open while the write is in flight.
                event.preventDefault();
                if (deleting) remove.mutate(deleting.path);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
