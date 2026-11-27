import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { notConfiguredError, supabase } from "./supabase";
import {
  mapApplication,
  mapBooking,
  mapFeedback,
  mapInquiry,
  mapJobApplication,
  type CreatorApplication,
  type CreatorApplicationRow,
  type Feedback,
  type FeedbackRow,
  type JobApplication,
  type JobApplicationRow,
  type ProjectInquiry,
  type ProjectInquiryRow,
  type StudioBooking,
  type StudioBookingRow,
  type TableName,
} from "./types";

// ============================================================
// DATA ACCESS (stage 07 / 09 — fetch & write paths)
//
// Every screen reads through these hooks; nothing calls
// supabase directly from a component. Failures are logged for
// debugging but surfaced as plain-English messages only
// (stage 07: never a raw database error).
// ============================================================

export const queryKeys = {
  applications: ["applications"] as const,
  jobApplications: ["job_applications"] as const,
  inquiries: ["inquiries"] as const,
  bookings: ["bookings"] as const,
  feedback: ["feedback"] as const,
  counts: ["counts"] as const,
  latest: ["latest"] as const,
  analytics: ["analytics"] as const,
  realtime: ["analytics", "realtime"] as const,
};

const loadError = (what: string, detail: unknown): Error => {
  console.error(`[admin] failed to load ${what}`, detail);
  return new Error(`Couldn't load ${what} — check your connection and retry.`);
};

// --- Lists --------------------------------------------------

export function useApplications() {
  return useQuery({
    queryKey: queryKeys.applications,
    queryFn: async (): Promise<CreatorApplication[]> => {
      if (!supabase) throw notConfiguredError();
      const { data, error } = await supabase
        .from("creator_applications")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw loadError("applications", error);
      return ((data ?? []) as CreatorApplicationRow[]).map(mapApplication);
    },
  });
}

// Short CV applications from /careers/customer-relations (stage 28).
export function useJobApplications() {
  return useQuery({
    queryKey: queryKeys.jobApplications,
    queryFn: async (): Promise<JobApplication[]> => {
      if (!supabase) throw notConfiguredError();
      const { data, error } = await supabase
        .from("job_applications")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw loadError("position applications", error);
      return ((data ?? []) as JobApplicationRow[]).map(mapJobApplication);
    },
  });
}

export function useInquiries() {
  return useQuery({
    queryKey: queryKeys.inquiries,
    queryFn: async (): Promise<ProjectInquiry[]> => {
      if (!supabase) throw notConfiguredError();
      const { data, error } = await supabase
        .from("project_inquiries")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw loadError("project briefs", error);
      return ((data ?? []) as ProjectInquiryRow[]).map(mapInquiry);
    },
  });
}

export function useBookings() {
  return useQuery({
    queryKey: queryKeys.bookings,
    queryFn: async (): Promise<StudioBooking[]> => {
      if (!supabase) throw notConfiguredError();
      const { data, error } = await supabase
        .from("studio_bookings")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw loadError("bookings", error);
      return ((data ?? []) as StudioBookingRow[]).map(mapBooking);
    },
  });
}

export function useFeedback() {
  return useQuery({
    queryKey: queryKeys.feedback,
    queryFn: async (): Promise<Feedback[]> => {
      if (!supabase) throw notConfiguredError();
      const { data, error } = await supabase
        .from("feedback_responses")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw loadError("launch feedback", error);
      return ((data ?? []) as FeedbackRow[]).map(mapFeedback);
    },
  });
}

// --- Dashboard counts (stage 06: three numbers only) --------

export interface DashboardCounts {
  newApplications: number;
  openBriefs: number;
  pendingBookings: number;
}

export function useCounts() {
  return useQuery({
    queryKey: queryKeys.counts,
    queryFn: async (): Promise<DashboardCounts> => {
      if (!supabase) throw notConfiguredError();
      const [apps, positionApps, briefs, bookings] = await Promise.all([
        supabase
          .from("creator_applications")
          .select("id", { count: "exact", head: true })
          .eq("status", "new"),
        supabase
          .from("job_applications")
          .select("id", { count: "exact", head: true })
          .eq("status", "new"),
        supabase
          .from("project_inquiries")
          .select("id", { count: "exact", head: true })
          .in("status", ["new", "contacted"]),
        supabase
          .from("studio_bookings")
          .select("id", { count: "exact", head: true })
          .eq("status", "pending"),
      ]);
      // The Customer Relations short form is the newest source: if its
      // table hasn't been created yet (SQL not run), count 0 here — the
      // Applications screen reports that error on its own tab instead
      // of blanking every dashboard card.
      if (positionApps.error) {
        console.error("[admin] job_applications count failed", positionApps.error);
      }
      const error = apps.error ?? briefs.error ?? bookings.error;
      if (error) throw loadError("the dashboard counts", error);
      return {
        // One "New applications" number across both career forms —
        // the creator form and the position (Customer Relations) form.
        newApplications: (apps.count ?? 0) + (positionApps.count ?? 0),
        openBriefs: briefs.count ?? 0,
        pendingBookings: bookings.count ?? 0,
      };
    },
  });
}

// --- Latest activity (merged across the four tables) -------

export interface LatestItem {
  id: string;
  kind: "Application" | "Position application" | "Brief" | "Booking";
  title: string;
  meta: string;
  status: string;
  createdAt: string;
  to: string;
}

export function useLatestItems() {
  return useQuery({
    queryKey: queryKeys.latest,
    queryFn: async (): Promise<LatestItem[]> => {
      if (!supabase) throw notConfiguredError();
      const [apps, positionApps, briefs, bookings] = await Promise.all([
        supabase
          .from("creator_applications")
          .select("id, created_at, full_name, location, status")
          .order("created_at", { ascending: false })
          .limit(3),
        supabase
          .from("job_applications")
          .select("id, created_at, full_name, position, status")
          .order("created_at", { ascending: false })
          .limit(3),
        supabase
          .from("project_inquiries")
          .select("id, created_at, name, service, status")
          .order("created_at", { ascending: false })
          .limit(3),
        supabase
          .from("studio_bookings")
          // "*" rather than a column list: the mode columns are not
          // in the schema until the migration runs, and naming a
          // missing column makes PostgREST reject the whole query.
          .select("*")
          .order("created_at", { ascending: false })
          .limit(3),
      ]);
      // Same tolerance as the counts: a job_applications table that
      // doesn't exist yet must not blank the whole feed.
      if (positionApps.error) {
        console.error("[admin] job_applications latest failed", positionApps.error);
      }
      const error = apps.error ?? briefs.error ?? bookings.error;
      if (error) throw loadError("latest activity", error);

      const items: LatestItem[] = [
        ...(apps.data ?? []).map((row) => ({
          id: row.id as string,
          kind: "Application" as const,
          title: row.full_name as string,
          meta: row.location as string,
          status: row.status as string,
          createdAt: row.created_at as string,
          to: "/applications",
        })),
        ...(positionApps.data ?? []).map((row) => ({
          id: row.id as string,
          kind: "Position application" as const,
          title: row.full_name as string,
          meta: row.position as string,
          status: row.status as string,
          createdAt: row.created_at as string,
          // Deep-links straight to the Customer Relations tab.
          to: "/applications?source=position",
        })),
        ...(briefs.data ?? []).map((row) => ({
          id: row.id as string,
          kind: "Brief" as const,
          title: row.name as string,
          meta: row.service as string,
          status: row.status as string,
          createdAt: row.created_at as string,
          to: "/inquiries",
        })),
        ...(bookings.data ?? []).map((row) => {
          const mode =
            row.mode === "space"
              ? "Space only"
              : row.mode === "crew"
                ? "With O Studio"
                : null;
          return {
            id: row.id as string,
            kind: "Booking" as const,
            title: row.name as string,
            meta: mode ? `${row.studio as string} · ${mode}` : (row.studio as string),
            status: row.status as string,
            createdAt: row.created_at as string,
            to: "/bookings",
          };
        }),
      ];

      return items
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 6);
    },
  });
}

// --- Analytics (GA4 copied into Supabase, stage 29) --------

export interface AnalyticsDay {
  day: string;
  users: number;
  new_users: number;
  returning_users: number;
  sessions: number;
  page_views: number;
  synced_at: string;
}

export interface AnalyticsTopPage {
  path: string;
  views: number;
}

export interface AnalyticsSnapshot {
  days: AnalyticsDay[]; // newest first, up to 30
  topPages: AnalyticsTopPage[];
  lastSync: string | null;
}

// Live card payload from the ga-stats realtime mode — returned straight
// from Google on every poll, never stored (realtime numbers expire).
export interface RealtimeEvent {
  name: string;
  count: number;
}

export interface RealtimePlace {
  device: string;
  country: string;
  users: number;
}

export interface RealtimeStats {
  active: number;
  views: number;
  events: RealtimeEvent[];
  places: RealtimePlace[];
  fetchedAt: string;
}

export function useAnalytics() {
  return useQuery({
    queryKey: queryKeys.analytics,
    queryFn: async (): Promise<AnalyticsSnapshot> => {
      if (!supabase) throw notConfiguredError();
      const [days, meta] = await Promise.all([
        supabase
          .from("analytics_daily")
          .select("*")
          .order("day", { ascending: false })
          .limit(30),
        supabase.from("analytics_meta").select("*").in("key", ["top_pages", "last_sync"]),
      ]);
      if (days.error) throw loadError("analytics", days.error);
      if (meta.error) throw loadError("analytics", meta.error);
      type MetaRow = { key: string; value: unknown; synced_at: string };
      const metaRows = (meta.data ?? []) as MetaRow[];
      const topValue = metaRows.find((row) => row.key === "top_pages")?.value;
      const syncValue = metaRows.find((row) => row.key === "last_sync")?.value;
      const lastSync =
        (syncValue as { at?: string } | null)?.at ?? null;
      return {
        days: (days.data ?? []) as AnalyticsDay[],
        topPages: (Array.isArray(topValue) ? topValue : []) as AnalyticsTopPage[],
        lastSync,
      };
    },
  });
}

// Refresh button: runs the ga-stats edge function (Google → Supabase),
// then reloads the stored rows. Errors surface the function's own message.
export function useSyncAnalytics() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (): Promise<void> => {
      if (!supabase) throw notConfiguredError();
      const { error } = await supabase.functions.invoke("ga-stats");
      if (error) {
        const context = (error as { context?: Response }).context;
        let detail = "Couldn't reach the analytics sync — check its setup and retry.";
        if (context) {
          try {
            const body = (await context.json()) as { error?: string };
            if (body.error) detail = body.error;
          } catch {
            /* body wasn't JSON — keep the generic copy */
          }
        }
        console.error("[admin] analytics sync failed", error);
        throw new Error(detail);
      }
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.analytics });
      toast.success("Analytics synced from Google");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Couldn't sync analytics — retry.");
    },
  });
}

// Live card: the same edge function in realtime mode, polled every minute
// while the Analytics page is open. Realtime has its own Google quota
// (200k tokens/day) so polling never starves the Refresh sync. Polling
// stops itself if a fetch fails — e.g. the function hasn't been
// redeployed with realtime mode yet.
export function useRealtimeAnalytics() {
  return useQuery({
    queryKey: queryKeys.realtime,
    queryFn: async (): Promise<RealtimeStats> => {
      if (!supabase) throw notConfiguredError();
      const { data, error } = await supabase.functions.invoke("ga-stats", {
        body: { mode: "realtime" },
      });
      if (error) {
        const context = (error as { context?: Response }).context;
        let detail = "Couldn't reach live analytics — retry in a moment.";
        if (context) {
          try {
            const payload = (await context.json()) as { error?: string };
            if (payload.error) detail = payload.error;
          } catch {
            /* body wasn't JSON — keep the generic copy */
          }
        }
        console.error("[admin] realtime analytics failed", error);
        throw new Error(detail);
      }
      const stats = data as Partial<RealtimeStats> | null;
      if (typeof stats?.active !== "number") {
        // Old function build: it ignored the mode and ran a full sync.
        throw new Error("Live view isn't in the deployed ga-stats yet — redeploy it, then retry.");
      }
      return stats as RealtimeStats;
    },
    staleTime: 30_000,
    // Poll only while the last fetch succeeded (v5: the callback gets the query).
    refetchInterval: (query) => (query.state.status === "success" ? 60_000 : false),
  });
}

// --- Status updates (stage 07: optimistic + rollback) -------

const listKeyFor = (table: TableName): readonly string[] => {
  if (table === "creator_applications") return queryKeys.applications;
  if (table === "job_applications") return queryKeys.jobApplications;
  if (table === "project_inquiries") return queryKeys.inquiries;
  if (table === "feedback_responses") return queryKeys.feedback;
  return queryKeys.bookings;
};

const ALL_LIST_KEYS: readonly (readonly string[])[] = [
  queryKeys.applications,
  queryKeys.jobApplications,
  queryKeys.inquiries,
  queryKeys.bookings,
  queryKeys.feedback,
  queryKeys.counts,
  queryKeys.latest,
];

const invalidateAll = (client: QueryClient): void => {
  void client.invalidateQueries();
};

export interface StatusChange {
  table: TableName;
  id: string;
  status: string;
}

export function useUpdateStatus() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async ({ table, id, status }: StatusChange): Promise<void> => {
      if (!supabase) throw notConfiguredError();
      const { error } = await supabase.from(table).update({ status }).eq("id", id);
      if (error) {
        console.error("[admin] status update failed", error);
        throw new Error("Couldn't save that change — check your connection and retry.");
      }
    },

    onMutate: async ({ table, id, status }: StatusChange) => {
      const key = listKeyFor(table);
      for (const k of ALL_LIST_KEYS) void client.cancelQueries({ queryKey: k });
      const previous = client.getQueryData(key);
      client.setQueryData(key, (old: unknown) => {
        if (!Array.isArray(old)) return old;
        return (old as Array<{ id: string; status: string }>).map((row) =>
          row.id === id ? { ...row, status } : row
        );
      });
      return { key, previous };
    },

    onError: (error, _variables, context) => {
      if (context?.previous !== undefined) {
        client.setQueryData(context.key, context.previous);
      }
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't save that change — check your connection and retry."
      );
    },

    onSettled: () => {
      invalidateAll(client);
    },
  });
}

// --- Deletions (test/dummy entries) ------------------------
// Same optimistic pattern as status updates: the row disappears
// immediately and comes back with a toast if the write fails.

export interface RowRef {
  table: TableName;
  id: string;
}

export function useDeleteRow() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async ({ table, id }: RowRef): Promise<void> => {
      if (!supabase) throw notConfiguredError();
      const { error } = await supabase.from(table).delete().eq("id", id);
      if (error) {
        console.error("[admin] delete failed", error);
        throw new Error("Couldn't delete that response — check your connection and retry.");
      }
    },

    onMutate: async ({ table, id }: RowRef) => {
      const key = listKeyFor(table);
      for (const k of ALL_LIST_KEYS) void client.cancelQueries({ queryKey: k });
      const previous = client.getQueryData(key);
      client.setQueryData(key, (old: unknown) => {
        if (!Array.isArray(old)) return old;
        return (old as Array<{ id: string }>).filter((row) => row.id !== id);
      });
      return { key, previous };
    },

    onError: (error, _variables, context) => {
      if (context?.previous !== undefined) {
        client.setQueryData(context.key, context.previous);
      }
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't delete that response — check your connection and retry."
      );
    },

    onSettled: () => {
      invalidateAll(client);
    },
  });
}
