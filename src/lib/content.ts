import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { notConfiguredError, supabase } from "./supabase";

// ============================================================
// CMS CONTENT (stage 15) — portfolio projects
//
// The admin dashboard is the single source of truth for the
// site's content. Same two-shape convention as lib/types.ts:
//   ProjectRow       = snake_case columns (DDL in the site's
//                      supabase/cms_content_migration.sql)
//   PortfolioProject = camelCase shape the screens render
//   mapProject()     = the one place the two shapes meet —
//                      screens never see snake_case.
//
// RLS: the signed-in session (authenticated role) reads and
// writes everything; the public site reads published rows as
// anon. Failures are logged for debugging but surfaced as
// plain-English messages only (stage 07 rule).
// ============================================================

export interface ProjectRow {
  id: string;
  created_at: string;
  updated_at: string;
  slug: string;
  title: string;
  client: string;
  year: number;
  categories: string[];
  service_category: string;
  description: string;
  cover_image: string;
  gallery: string[];
  deliverables: string[];
  results: string | null;
  behind_the_scenes: string | null;
  testimonial_quote: string | null;
  testimonial_author: string | null;
  testimonial_role: string | null;
  media_poster: string | null;
  media_video: string | null;
  media_alt: string | null;
  sort_order: number;
  published: boolean;
}

export interface PortfolioProject {
  id: string;
  slug: string;
  title: string;
  client: string;
  year: number;
  categories: string[];
  serviceCategory: string;
  description: string;
  coverImage: string;
  gallery: string[];
  deliverables: string[];
  results?: string;
  behindTheScenes?: string;
  testimonial?: { quote: string; author: string; role?: string };
  media?: { poster: string; video?: string; alt?: string };
  sortOrder: number;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export function mapProject(row: ProjectRow): PortfolioProject {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    client: row.client,
    year: row.year,
    categories: row.categories ?? [],
    serviceCategory: row.service_category,
    description: row.description,
    coverImage: row.cover_image,
    gallery: row.gallery ?? [],
    deliverables: row.deliverables ?? [],
    results: row.results ?? undefined,
    behindTheScenes: row.behind_the_scenes ?? undefined,
    testimonial: row.testimonial_quote
      ? {
          quote: row.testimonial_quote,
          author: row.testimonial_author ?? "",
          role: row.testimonial_role ?? undefined,
        }
      : undefined,
    media: row.media_poster
      ? {
          poster: row.media_poster,
          video: row.media_video ?? undefined,
          alt: row.media_alt ?? undefined,
        }
      : undefined,
    sortOrder: row.sort_order,
    published: row.published,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// --- Option vocabularies (shared by every content screen) ---

/** The six service categories the site architecture knows. */
export const SERVICE_OPTIONS = [
  { value: "media-events", label: "Media & Events" },
  { value: "film-production", label: "Film & Production" },
  { value: "content-entertainment", label: "Content & Entertainment" },
  { value: "technology", label: "Technology & Digital Solutions" },
  { value: "creative-services", label: "Creative Services" },
  { value: "studio-rental", label: "Studio Rental" },
] as const;

/** Filter chips — mirrors portfolioFilters on the public site. */
export const PORTFOLIO_FILTER_OPTIONS = [
  { value: "photography", label: "Photography" },
  { value: "videography", label: "Videography" },
  { value: "events", label: "Events" },
  { value: "documentary", label: "Documentary" },
  { value: "design", label: "Design" },
  { value: "branding", label: "Branding" },
  { value: "websites", label: "Websites" },
  { value: "ai-digital", label: "AI / Digital" },
] as const;

export const contentKeys = {
  projects: ["content", "projects"] as const,
  services: ["content", "services"] as const,
  journals: ["content", "journals"] as const,
  faqs: ["content", "faqs"] as const,
  media: ["content", "media"] as const,
  filters: ["content", "filters"] as const,
  settings: ["content", "settings"] as const,
};

const loadError = (what: string, detail: unknown): Error => {
  console.error(`[admin] failed to load ${what}`, detail);
  return new Error(`Couldn't load ${what} — check your connection and retry.`);
};

// --- List ----------------------------------------------------

export function useProjects() {
  return useQuery({
    queryKey: contentKeys.projects,
    queryFn: async (): Promise<PortfolioProject[]> => {
      if (!supabase) throw notConfiguredError();
      const { data, error } = await supabase
        .from("projects")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false });
      if (error) throw loadError("projects", error);
      return ((data ?? []) as ProjectRow[]).map(mapProject);
    },
  });
}

// --- Create / update ----------------------------------------

/** Everything the form collects; `id` present → update, absent → insert. */
export interface ProjectDraft {
  id?: string;
  slug: string;
  title: string;
  client: string;
  year: number;
  categories: string[];
  serviceCategory: string;
  description: string;
  coverImage: string;
  gallery: string[];
  deliverables: string[];
  results: string | null;
  behindTheScenes: string | null;
  testimonialQuote: string | null;
  testimonialAuthor: string | null;
  testimonialRole: string | null;
  mediaPoster: string | null;
  mediaVideo: string | null;
  mediaAlt: string | null;
  sortOrder: number;
  published: boolean;
}

const draftToRow = (draft: ProjectDraft) => ({
  slug: draft.slug,
  title: draft.title,
  client: draft.client,
  year: draft.year,
  categories: draft.categories,
  service_category: draft.serviceCategory,
  description: draft.description,
  cover_image: draft.coverImage,
  gallery: draft.gallery,
  deliverables: draft.deliverables,
  results: draft.results,
  behind_the_scenes: draft.behindTheScenes,
  testimonial_quote: draft.testimonialQuote,
  testimonial_author: draft.testimonialAuthor,
  testimonial_role: draft.testimonialRole,
  media_poster: draft.mediaPoster,
  media_video: draft.mediaVideo,
  media_alt: draft.mediaAlt,
  sort_order: draft.sortOrder,
  published: draft.published,
});

export function useSaveProject() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (draft: ProjectDraft): Promise<void> => {
      if (!supabase) throw notConfiguredError();
      const row = draftToRow(draft);
      const result = draft.id
        ? await supabase.from("projects").update(row).eq("id", draft.id)
        : await supabase.from("projects").insert(row);
      if (result.error) {
        console.error("[admin] project save failed", result.error);
        if (result.error.code === "23505") {
          throw new Error(
            "That slug is already used by another project — pick a different one."
          );
        }
        throw new Error("Couldn't save the project — check your connection and retry.");
      }
    },

    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't save the project — check your connection and retry."
      );
    },

    onSettled: () => {
      void client.invalidateQueries({ queryKey: contentKeys.projects });
    },
  });
}

// --- Delete (optimistic, same pattern as useDeleteRow) ------

export function useDeleteProject() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      if (!supabase) throw notConfiguredError();
      const { error } = await supabase.from("projects").delete().eq("id", id);
      if (error) {
        console.error("[admin] project delete failed", error);
        throw new Error("Couldn't delete that project — check your connection and retry.");
      }
    },

    onMutate: async (id: string) => {
      await client.cancelQueries({ queryKey: contentKeys.projects });
      const previous = client.getQueryData(contentKeys.projects);
      client.setQueryData(contentKeys.projects, (old: unknown) => {
        if (!Array.isArray(old)) return old;
        return (old as PortfolioProject[]).filter((project) => project.id !== id);
      });
      return { previous };
    },

    onError: (error, _id, context) => {
      if (context) client.setQueryData(contentKeys.projects, context.previous);
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't delete that project — check your connection and retry."
      );
    },

    onSettled: () => {
      void client.invalidateQueries({ queryKey: contentKeys.projects });
    },
  });
}

// ============================================================
// SERVICE CATEGORIES (stage 17)
//
// The six categories are a closed set — the DDL checks the slug —
// so this screen edits their copy, ordering and media; it never
// invents a seventh. Same two-shape convention as projects:
// ServiceRow = the columns, CmsService = what screens render.
// ============================================================

export interface ServiceStep {
  title: string;
  description: string;
}

export interface ServiceRow {
  id: string;
  created_at: string;
  updated_at: string;
  slug: string;
  name: string;
  short_name: string;
  tagline: string;
  description: string;
  who_its_for: string;
  included: string[];
  deliverables: string[];
  process: ServiceStep[];
  sub_services: string[];
  starting_price: string | null;
  related_project_categories: string[];
  icon: string;
  media_poster: string | null;
  media_video: string | null;
  media_alt: string | null;
  sort_order: number;
  published: boolean;
}

export interface CmsService {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  whoItsFor: string;
  included: string[];
  deliverables: string[];
  process: ServiceStep[];
  subServices: string[];
  startingPrice?: string;
  relatedProjectCategories: string[];
  icon: string;
  media?: { poster: string; video?: string; alt?: string };
  sortOrder: number;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export function mapService(row: ServiceRow): CmsService {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    shortName: row.short_name,
    tagline: row.tagline,
    description: row.description,
    whoItsFor: row.who_its_for,
    included: row.included ?? [],
    deliverables: row.deliverables ?? [],
    process: row.process ?? [],
    subServices: row.sub_services ?? [],
    startingPrice: row.starting_price ?? undefined,
    relatedProjectCategories: row.related_project_categories ?? [],
    icon: row.icon,
    media: row.media_poster
      ? {
          poster: row.media_poster,
          video: row.media_video ?? undefined,
          alt: row.media_alt ?? undefined,
        }
      : undefined,
    sortOrder: row.sort_order,
    published: row.published,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Icon names the site can resolve (mirrors iconMap in the site's
 * src/lib/icons.tsx — anything else falls back to Sparkles there).
 */
export const SERVICE_ICON_OPTIONS = [
  "Camera",
  "Clapperboard",
  "Music",
  "Code",
  "Palette",
  "PartyPopper",
  "BookOpen",
  "Film",
  "Globe",
  "Sparkles",
  "Bot",
  "MessageCircle",
  "Settings",
] as const;

// --- List ----------------------------------------------------

/** The admin reads every row (published or not); the site filters later. */
export function useServices() {
  return useQuery({
    queryKey: contentKeys.services,
    queryFn: async (): Promise<CmsService[]> => {
      if (!supabase) throw notConfiguredError();
      const { data, error } = await supabase
        .from("service_categories")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false });
      if (error) throw loadError("services", error);
      return ((data ?? []) as ServiceRow[]).map(mapService);
    },
  });
}

// --- Create / update ----------------------------------------

/** Everything the form collects; `id` present → update, absent → insert. */
export interface ServiceDraft {
  id?: string;
  slug: string;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  whoItsFor: string;
  included: string[];
  deliverables: string[];
  process: ServiceStep[];
  subServices: string[];
  startingPrice: string | null;
  relatedProjectCategories: string[];
  icon: string;
  mediaPoster: string | null;
  mediaVideo: string | null;
  mediaAlt: string | null;
  sortOrder: number;
  published: boolean;
}

const draftToServiceRow = (draft: ServiceDraft) => ({
  slug: draft.slug,
  name: draft.name,
  short_name: draft.shortName,
  tagline: draft.tagline,
  description: draft.description,
  who_its_for: draft.whoItsFor,
  included: draft.included,
  deliverables: draft.deliverables,
  process: draft.process,
  sub_services: draft.subServices,
  starting_price: draft.startingPrice,
  related_project_categories: draft.relatedProjectCategories,
  icon: draft.icon,
  media_poster: draft.mediaPoster,
  media_video: draft.mediaVideo,
  media_alt: draft.mediaAlt,
  sort_order: draft.sortOrder,
  published: draft.published,
});

export function useSaveService() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (draft: ServiceDraft): Promise<void> => {
      if (!supabase) throw notConfiguredError();
      const row = draftToServiceRow(draft);
      const result = draft.id
        ? await supabase
            .from("service_categories")
            .update(row)
            .eq("id", draft.id)
        : await supabase.from("service_categories").insert(row);
      if (result.error) {
        console.error("[admin] service save failed", result.error);
        if (result.error.code === "23505") {
          throw new Error(
            "That category already exists — edit the existing row instead."
          );
        }
        throw new Error("Couldn't save the service — check your connection and retry.");
      }
    },

    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't save the service — check your connection and retry."
      );
    },

    onSettled: () => {
      void client.invalidateQueries({ queryKey: contentKeys.services });
    },
  });
}

// --- Delete (optimistic, same pattern as useDeleteProject) ---

export function useDeleteService() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      if (!supabase) throw notConfiguredError();
      const { error } = await supabase
        .from("service_categories")
        .delete()
        .eq("id", id);
      if (error) {
        console.error("[admin] service delete failed", error);
        throw new Error("Couldn't delete that service — check your connection and retry.");
      }
    },

    onMutate: async (id: string) => {
      await client.cancelQueries({ queryKey: contentKeys.services });
      const previous = client.getQueryData(contentKeys.services);
      client.setQueryData(contentKeys.services, (old: unknown) => {
        if (!Array.isArray(old)) return old;
        return (old as CmsService[]).filter((service) => service.id !== id);
      });
      return { previous };
    },

    onError: (error, _id, context) => {
      if (context) client.setQueryData(contentKeys.services, context.previous);
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't delete that service — check your connection and retry."
      );
    },

    onSettled: () => {
      void client.invalidateQueries({ queryKey: contentKeys.services });
    },
  });
}

// ============================================================
// JOURNAL POSTS (stage 18)
//
// Stories as ordered paragraph lists (one array element per
// paragraph). post_date is the article date the site renders;
// lists sort newest-first after sort_order. Category is the
// closed set the DDL checks — the site groups by it too.
// ============================================================

export interface JournalRow {
  id: string;
  created_at: string;
  updated_at: string;
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  post_date: string;
  read_time: string;
  cover_image: string;
  content: string[];
  sort_order: number;
  published: boolean;
}

export interface CmsJournalPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  postDate: string;
  readTime: string;
  coverImage: string;
  content: string[];
  sortOrder: number;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export function mapJournal(row: JournalRow): CmsJournalPost {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    category: row.category,
    postDate: row.post_date,
    readTime: row.read_time,
    coverImage: row.cover_image,
    content: row.content ?? [],
    sortOrder: row.sort_order,
    published: row.published,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** The categories the DDL allows (labels match the site's). */
export const JOURNAL_CATEGORY_OPTIONS = [
  { value: "case-study", label: "Case Study" },
  { value: "behind-the-scenes", label: "Behind The Scenes" },
  { value: "insights", label: "Insights" },
  { value: "technology", label: "Technology" },
  { value: "tutorials", label: "Tutorials & Guides" },
  { value: "announcements", label: "Announcements" },
  { value: "culture", label: "Culture & Team" },
] as const;

// --- List ----------------------------------------------------

/** The admin reads every row (published or not); the site filters later. */
export function useJournals() {
  return useQuery({
    queryKey: contentKeys.journals,
    queryFn: async (): Promise<CmsJournalPost[]> => {
      if (!supabase) throw notConfiguredError();
      const { data, error } = await supabase
        .from("journal_posts")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("post_date", { ascending: false });
      if (error) throw loadError("journal posts", error);
      return ((data ?? []) as JournalRow[]).map(mapJournal);
    },
  });
}

// --- Create / update ----------------------------------------

/** Everything the form collects; `id` present → update, absent → insert. */
export interface JournalDraft {
  id?: string;
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  postDate: string;
  readTime: string;
  coverImage: string;
  content: string[];
  sortOrder: number;
  published: boolean;
}

const draftToJournalRow = (draft: JournalDraft) => ({
  slug: draft.slug,
  title: draft.title,
  excerpt: draft.excerpt,
  category: draft.category,
  post_date: draft.postDate,
  read_time: draft.readTime,
  cover_image: draft.coverImage,
  content: draft.content,
  sort_order: draft.sortOrder,
  published: draft.published,
});

export function useSaveJournal() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (draft: JournalDraft): Promise<void> => {
      if (!supabase) throw notConfiguredError();
      const row = draftToJournalRow(draft);
      const result = draft.id
        ? await supabase.from("journal_posts").update(row).eq("id", draft.id)
        : await supabase.from("journal_posts").insert(row);
      if (result.error) {
        console.error("[admin] journal save failed", result.error);
        if (result.error.code === "23505") {
          throw new Error(
            "That slug is already used by another post — pick a different one."
          );
        }
        if (result.error.code === "23514") {
          throw new Error(
            "The database rejected this category — run supabase/journal_categories_expansion.sql once in the Supabase SQL editor, then retry."
          );
        }
        throw new Error("Couldn't save the post — check your connection and retry.");
      }
    },

    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't save the post — check your connection and retry."
      );
    },

    onSettled: () => {
      void client.invalidateQueries({ queryKey: contentKeys.journals });
    },
  });
}

// --- Delete (optimistic, same pattern as useDeleteProject) ---

export function useDeleteJournal() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      if (!supabase) throw notConfiguredError();
      const { error } = await supabase
        .from("journal_posts")
        .delete()
        .eq("id", id);
      if (error) {
        console.error("[admin] journal delete failed", error);
        throw new Error("Couldn't delete that post — check your connection and retry.");
      }
    },

    onMutate: async (id: string) => {
      await client.cancelQueries({ queryKey: contentKeys.journals });
      const previous = client.getQueryData(contentKeys.journals);
      client.setQueryData(contentKeys.journals, (old: unknown) => {
        if (!Array.isArray(old)) return old;
        return (old as CmsJournalPost[]).filter((post) => post.id !== id);
      });
      return { previous };
    },

    onError: (error, _id, context) => {
      if (context) client.setQueryData(contentKeys.journals, context.previous);
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't delete that post — check your connection and retry."
      );
    },

    onSettled: () => {
      void client.invalidateQueries({ queryKey: contentKeys.journals });
    },
  });
}

// ============================================================
// FAQ ITEMS (stage 19)
//
// Question/answer pairs the site's accordion lists in
// sort_order. category is the closed set the DDL checks — the
// site shows one flat list today, the category is stored for
// grouping and filtering later.
// ============================================================

export interface FaqRow {
  id: string;
  created_at: string;
  updated_at: string;
  question: string;
  answer: string;
  category: string;
  sort_order: number;
  published: boolean;
}

export interface CmsFaq {
  id: string;
  question: string;
  answer: string;
  category: string;
  sortOrder: number;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export function mapFaq(row: FaqRow): CmsFaq {
  return {
    id: row.id,
    question: row.question,
    answer: row.answer,
    category: row.category,
    sortOrder: row.sort_order,
    published: row.published,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** The five categories the DDL allows (labels match the site's). */
export const FAQ_CATEGORY_OPTIONS = [
  { value: "booking", label: "Booking" },
  { value: "pricing", label: "Pricing" },
  { value: "delivery", label: "Delivery" },
  { value: "services", label: "Services" },
  { value: "general", label: "General" },
] as const;

// --- List ----------------------------------------------------

/** The admin reads every row (published or not); the site filters later. */
export function useFaqs() {
  return useQuery({
    queryKey: contentKeys.faqs,
    queryFn: async (): Promise<CmsFaq[]> => {
      if (!supabase) throw notConfiguredError();
      const { data, error } = await supabase
        .from("faq_items")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw loadError("FAQ items", error);
      return ((data ?? []) as FaqRow[]).map(mapFaq);
    },
  });
}

// --- Create / update ----------------------------------------

/** Everything the form collects; `id` present → update, absent → insert. */
export interface FaqDraft {
  id?: string;
  question: string;
  answer: string;
  category: string;
  sortOrder: number;
  published: boolean;
}

export function useSaveFaq() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (draft: FaqDraft): Promise<void> => {
      if (!supabase) throw notConfiguredError();
      const row = {
        question: draft.question,
        answer: draft.answer,
        category: draft.category,
        sort_order: draft.sortOrder,
        published: draft.published,
      };
      const result = draft.id
        ? await supabase.from("faq_items").update(row).eq("id", draft.id)
        : await supabase.from("faq_items").insert(row);
      if (result.error) {
        console.error("[admin] FAQ save failed", result.error);
        if (result.error.code === "23514") {
          throw new Error(
            "The database rejected this category — it only allows booking, pricing, delivery, services or general."
          );
        }
        throw new Error("Couldn't save the FAQ — check your connection and retry.");
      }
    },

    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't save the FAQ — check your connection and retry."
      );
    },

    onSettled: () => {
      void client.invalidateQueries({ queryKey: contentKeys.faqs });
    },
  });
}

// --- Delete (optimistic, same pattern as the other screens) --

export function useDeleteFaq() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      if (!supabase) throw notConfiguredError();
      const { error } = await supabase
        .from("faq_items")
        .delete()
        .eq("id", id);
      if (error) {
        console.error("[admin] FAQ delete failed", error);
        throw new Error("Couldn't delete that FAQ — check your connection and retry.");
      }
    },

    onMutate: async (id: string) => {
      await client.cancelQueries({ queryKey: contentKeys.faqs });
      const previous = client.getQueryData(contentKeys.faqs);
      client.setQueryData(contentKeys.faqs, (old: unknown) => {
        if (!Array.isArray(old)) return old;
        return (old as CmsFaq[]).filter((item) => item.id !== id);
      });
      return { previous };
    },

    onError: (error, _id, context) => {
      if (context) client.setQueryData(contentKeys.faqs, context.previous);
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't delete that FAQ — check your connection and retry."
      );
    },

    onSettled: () => {
      void client.invalidateQueries({ queryKey: contentKeys.faqs });
    },
  });
}

// ============================================================
// PORTFOLIO FILTERS (stage 20)
//
// The category chips above the portfolio grid. Structural UI:
// no published flag — anon always reads. "All" is NOT a row;
// the site pins that chip itself. Projects and services point
// at a filter by its value, so values stay locked on edit.
// ============================================================

export interface FilterRow {
  id: string;
  created_at: string;
  updated_at: string;
  value: string;
  label: string;
  sort_order: number;
}

export interface CmsFilter {
  id: string;
  value: string;
  label: string;
  sortOrder: number;
  updatedAt: string;
}

export function mapFilter(row: FilterRow): CmsFilter {
  return {
    id: row.id,
    value: row.value,
    label: row.label,
    sortOrder: row.sort_order,
    updatedAt: row.updated_at,
  };
}

/** The chip list for the Filters screen (empty → run the seed). */
export function useFilterRows() {
  return useQuery({
    queryKey: contentKeys.filters,
    queryFn: async (): Promise<CmsFilter[]> => {
      if (!supabase) throw notConfiguredError();
      const { data, error } = await supabase
        .from("portfolio_filters")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw loadError("portfolio filters", error);
      return ((data ?? []) as FilterRow[]).map(mapFilter);
    },
  });
}

/**
 * Options for the project/service forms — the static list until
 * the table has rows (or errors), so chip pickers never go blank.
 */
export function usePortfolioFilters(): { value: string; label: string }[] {
  const rows = useFilterRows();
  if (!rows.data || rows.data.length === 0) {
    return PORTFOLIO_FILTER_OPTIONS.map((option) => ({ ...option }));
  }
  return rows.data.map((row) => ({ value: row.value, label: row.label }));
}

// --- Create / update ----------------------------------------

/** Everything the form collects; `id` present → update, absent → insert. */
export interface FilterDraft {
  id?: string;
  value: string;
  label: string;
  sortOrder: number;
}

export function useSaveFilter() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (draft: FilterDraft): Promise<void> => {
      if (!supabase) throw notConfiguredError();
      const row = {
        value: draft.value,
        label: draft.label,
        sort_order: draft.sortOrder,
      };
      const result = draft.id
        ? await supabase.from("portfolio_filters").update(row).eq("id", draft.id)
        : await supabase.from("portfolio_filters").insert(row);
      if (result.error) {
        console.error("[admin] filter save failed", result.error);
        if (result.error.code === "23505") {
          throw new Error(
            "That filter value is already used — pick a different one."
          );
        }
        throw new Error("Couldn't save the filter — check your connection and retry.");
      }
    },

    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't save the filter — check your connection and retry."
      );
    },

    onSettled: () => {
      void client.invalidateQueries({ queryKey: contentKeys.filters });
    },
  });
}

// --- Delete (optimistic, same pattern as the other screens) --

export function useDeleteFilter() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      if (!supabase) throw notConfiguredError();
      const { error } = await supabase
        .from("portfolio_filters")
        .delete()
        .eq("id", id);
      if (error) {
        console.error("[admin] filter delete failed", error);
        throw new Error("Couldn't delete that filter — check your connection and retry.");
      }
    },

    onMutate: async (id: string) => {
      await client.cancelQueries({ queryKey: contentKeys.filters });
      const previous = client.getQueryData(contentKeys.filters);
      client.setQueryData(contentKeys.filters, (old: unknown) => {
        if (!Array.isArray(old)) return old;
        return (old as CmsFilter[]).filter((item) => item.id !== id);
      });
      return { previous };
    },

    onError: (error, _id, context) => {
      if (context) client.setQueryData(contentKeys.filters, context.previous);
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't delete that filter — check your connection and retry."
      );
    },

    onSettled: () => {
      void client.invalidateQueries({ queryKey: contentKeys.filters });
    },
  });
}

// ============================================================
// SITE SETTINGS (stage 21) — the system values the site shows
// everywhere: contact details (footer, Careers page, WhatsApp
// buttons) and social links. Key/value table; the Settings form
// owns a fixed set of keys, and the site's seed
// (src/data/contact.ts) is its per-key fallback.
// ============================================================

export interface SettingRow {
  key: string;
  value: string;
  updated_at: string;
}

/** The keys the Settings form edits (snake_case = DB keys). */
export interface SiteSettings {
  contact_phone: string;
  contact_email: string;
  contact_address: string;
  contact_whatsapp_url: string;
  social_youtube: string;
  social_tiktok: string;
  social_instagram: string;
  social_facebook: string;
  social_whatsapp: string;
  // Home page copy (stage 22) — promise beats: one line per beat.
  home_hero_title: string;
  home_hero_sub: string;
  home_promise_lines: string;
  home_promise_sub: string;
  home_cta_title: string;
  home_cta_sub: string;
  home_work_heading: string;
  home_story_heading: string;
  home_journal_label: string;
  // Announcement bar (stages 23-24) — "true"/"false" on/off; the effect
  // picks the animation: typewriter | marquee | fade | static.
  announcement_enabled: string;
  announcement_text: string;
  announcement_link: string;
  announcement_effect: string;
}

/** Mirrors the site's seeds (src/data/contact.ts + home.ts) until rows exist. */
export const SETTINGS_SEED: SiteSettings = {
  contact_phone: "+234 704 225 1787",
  contact_email: "info@ostudioinnovations.com",
  contact_address: "174 Ikorodu Rd, Elediye Bus Stop, Onipanu, Lagos 102216, Lagos",
  contact_whatsapp_url: "https://wa.me/2347042251787",
  social_youtube: "https://www.youtube.com/@ostudioinnovations",
  social_tiktok:
    "https://www.tiktok.com/@ostudioinnovations?_r=1&_t=ZN-98zmnqYiFks",
  social_instagram: "#",
  social_facebook: "#",
  social_whatsapp: "https://wa.me/2347042251787",
  home_hero_title: "Where Creativity Meets Innovation.",
  home_hero_sub:
    "From your best moments to your biggest dreams, we make them real.",
  home_promise_lines: "We create.\nWe build.\nWe document.",
  home_promise_sub: "One studio. Every stage of your creative vision.",
  home_cta_title: "Let's make something.",
  home_cta_sub: "Tell us what you're planning.",
  home_work_heading: "Don't take our word for it.",
  home_story_heading: "What's your story?",
  home_journal_label: "More stories",
  announcement_enabled: "false",
  announcement_text: "",
  announcement_link: "",
  announcement_effect: "typewriter",
};

/** The raw query — rows as they are (undefined until the first result). */
export function useSettingsQuery() {
  return useQuery({
    queryKey: contentKeys.settings,
    queryFn: async (): Promise<SettingRow[]> => {
      if (!supabase) throw notConfiguredError();
      const { data, error } = await supabase
        .from("site_settings")
        .select("*")
        .order("key", { ascending: true });
      if (error) throw loadError("site settings", error);
      return (data ?? []) as SettingRow[];
    },
  });
}

/**
 * The form's values: CMS rows merged over the seed — a key with
 * no row keeps its seed value, so the form is never blank.
 */
export function useSettings(): SiteSettings {
  const rows = useSettingsQuery();
  if (rows.isError || !rows.data || rows.data.length === 0) {
    return { ...SETTINGS_SEED };
  }
  const merged: SiteSettings = { ...SETTINGS_SEED };
  for (const row of rows.data) {
    if (row.key in merged) merged[row.key as keyof SiteSettings] = row.value;
  }
  return merged;
}

// --- Save (one upsert for the whole form) -------------------

export function useSaveSettings() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (values: SiteSettings): Promise<void> => {
      if (!supabase) throw notConfiguredError();
      const rows = Object.entries(values).map(([key, value]) => ({
        key,
        value,
      }));
      const { error } = await supabase
        .from("site_settings")
        .upsert(rows, { onConflict: "key" });
      if (error) {
        console.error("[admin] settings save failed", error);
        throw new Error(
          "Couldn't save the settings — check your connection and retry."
        );
      }
    },

    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't save the settings — check your connection and retry."
      );
    },

    onSettled: () => {
      void client.invalidateQueries({ queryKey: contentKeys.settings });
    },
  });
}
