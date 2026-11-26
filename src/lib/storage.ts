import { notConfiguredError, supabase } from "./supabase";

// ============================================================
// MEDIA STORAGE (stage 15b) — uploads files to the public
// `media` bucket (schema: the site's cms_content_migration.sql)
// and returns the public URL the forms then save. Path rule:
//   media/<section>/<slug>/<timestamp>-<file>
// so every image a project owns sits in its own folder.
// ============================================================

// Supabase's default per-file cap; caught client-side for instant feedback.
const MAX_BYTES = 100 * 1024 * 1024;

const cleanSegment = (value: string, fallback: string): string => {
  const cleaned = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9.-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || fallback;
};

/** Upload one file and resolve to its public URL (plain-English failures). */
export async function uploadToMedia(
  file: File,
  section: string,
  folder: string
): Promise<string> {
  if (!supabase) throw notConfiguredError();
  if (file.size > MAX_BYTES) {
    throw new Error(
      `"${file.name}" is over the 100 MB limit — compress it and retry.`
    );
  }

  const name = cleanSegment(file.name, "file");
  const path = `${cleanSegment(section, "misc")}/${cleanSegment(folder, "drafts")}/${Date.now()}-${name}`;

  const { error } = await supabase.storage.from("media").upload(path, file);
  if (error) {
    console.error("[admin] media upload failed", error);
    if (/size|exceed|too large/i.test(error.message ?? "")) {
      throw new Error(
        `"${file.name}" is too large for storage — compress it and retry.`
      );
    }
    throw new Error("Couldn't upload that file — check your connection and retry.");
  }

  const { data } = supabase.storage.from("media").getPublicUrl(path);
  return data.publicUrl;
}

// --- Browsing the bucket (stage 19c) ------------------------

/** One entry inside the media bucket (a folder or a file). */
export interface MediaEntry {
  name: string;
  path: string;
  isFolder: boolean;
  mimetype: string;
  size: number;
}

/** List one folder's contents (path "" = bucket root = sections). */
export async function listMedia(path: string): Promise<MediaEntry[]> {
  if (!supabase) throw notConfiguredError();
  const { data, error } = await supabase.storage.from("media").list(path, {
    limit: 500,
    sortBy: { column: "name", order: "asc" },
  });
  if (error) {
    console.error("[admin] media list failed", error);
    throw new Error("Couldn't read this folder — check your connection and retry.");
  }
  return (data ?? []).map((entry) => ({
    name: entry.name,
    path: path ? `${path}/${entry.name}` : entry.name,
    isFolder: !entry.id,
    mimetype: (entry.metadata?.mimetype as string | undefined) ?? "",
    size: Number(entry.metadata?.size ?? 0),
  }));
}

/** The public URL a saved field already points at. */
export function mediaPublicUrl(path: string): string {
  if (!supabase) return "";
  const { data } = supabase.storage.from("media").getPublicUrl(path);
  return data.publicUrl;
}

/** Permanently remove one file from the bucket. */
export async function removeMedia(path: string): Promise<void> {
  if (!supabase) throw notConfiguredError();
  const { error } = await supabase.storage.from("media").remove([path]);
  if (error) {
    console.error("[admin] media delete failed", error);
    throw new Error("Couldn't delete that file — check your connection and retry.");
  }
}
