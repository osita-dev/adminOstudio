import { BarChart3, RefreshCw, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CountCard } from "@/components/layout/CountCard";
import { EmptyState, ErrorPanel, ListSkeleton } from "@/components/layout/ListScreen";
import { LiveCard } from "@/components/layout/LiveCard";
import { useAnalytics, useSyncAnalytics, type AnalyticsDay } from "@/lib/queries";
import { cn } from "@/lib/utils";

// ============================================================
// ANALYTICS (stage 29/30) — visitor numbers copied from Google
// Analytics into Supabase by the ga-stats edge function. Reads
// the stored rows directly; Refresh triggers a fresh sync. The
// Live card polls the same function's realtime mode every minute.
// ============================================================

const errorCopy = (error: unknown, fallback: string): string =>
  error instanceof Error ? error.message : fallback;

const isoDay = (offsetDays = 0): string => {
  const d = new Date(Date.now() - offsetDays * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
};

const sum = (rows: AnalyticsDay[], key: keyof AnalyticsDay): number =>
  rows.reduce((total, row) => total + (Number(row[key]) || 0), 0);

export default function Analytics() {
  const analytics = useAnalytics();
  const sync = useSyncAnalytics();

  const days = analytics.data?.days ?? []; // newest first, up to 30
  const topPages = analytics.data?.topPages ?? [];
  const lastSync = analytics.data?.lastSync ?? null;

  const todayUsers = days.find((row) => row.day === isoDay(0))?.users ?? 0;
  const yesterdayUsers = days.find((row) => row.day === isoDay(1))?.users ?? 0;
  const week = days.slice(0, 7);
  const newUsers = sum(days, "new_users");
  const returningUsers = sum(days, "returning_users");
  const splitTotal = newUsers + returningUsers;
  const maxUsers = Math.max(...days.map((row) => row.users), 1);

  const header = (
    <>
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-xs tracking-widest-plus uppercase text-primary">Traffic</p>
          <h1 className="font-serif-display text-3xl">Analytics</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Visitors to the site — copied from Google Analytics into your database.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {lastSync ? (
            <span className="text-xs text-muted-foreground">
              Synced {new Date(lastSync).toLocaleString()}
            </span>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full"
            disabled={sync.isPending}
            onClick={() => sync.mutate()}
          >
            <RefreshCw size={14} className={cn(sync.isPending && "animate-spin")} />
            {sync.isPending ? "Syncing…" : "Refresh"}
          </Button>
        </div>
      </div>
      {/* Live visitors (stage 30) — realtime GA4, polled every minute. */}
      <div className="mb-8">
        <LiveCard />
      </div>
    </>
  );

  if (analytics.isPending) {
    return (
      <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
        {header}
        <ListSkeleton rows={4} />
      </div>
    );
  }

  if (analytics.isError) {
    return (
      <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
        {header}
        <ErrorPanel
          message={errorCopy(analytics.error, "Couldn't load the visitor numbers.")}
          onRetry={() => void analytics.refetch()}
        />
      </div>
    );
  }

  if (days.length === 0) {
    return (
      <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
        {header}
        <EmptyState
          title="No numbers yet"
          hint="Press Refresh to pull your first visitor counts from Google Analytics."
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
      {header}

      {/* Four headline numbers */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <CountCard label="Today's visitors" value={todayUsers} icon={Users} />
        <CountCard label="Yesterday" value={yesterdayUsers} icon={Users} />
        <CountCard label="Last 7 days" value={sum(week, "users")} icon={BarChart3} />
        <CountCard label="Last 30 days" value={sum(days, "users")} icon={BarChart3} />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Daily bars */}
        <div className="rounded-2xl border border-border bg-card p-5 shadow-card lg:col-span-2">
          <p className="text-[11px] tracking-widest-plus uppercase text-muted-foreground">
            Daily visitors · last 30 days
          </p>
          <div className="mt-4 flex h-32 items-end gap-[3px]">
            {[...days].reverse().map((day) => (
              <div
                key={day.day}
                title={`${day.day} — ${day.users} visitors, ${day.sessions} sessions`}
                className="min-w-0 flex-1 rounded-t-sm bg-primary/70 transition-colors hover:bg-primary"
                style={{ height: `${Math.max((day.users / maxUsers) * 100, 2)}%` }}
              />
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {days[days.length - 1]?.day} → {days[0]?.day}
          </p>
        </div>

        {/* New vs returning */}
        <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
          <p className="text-[11px] tracking-widest-plus uppercase text-muted-foreground">
            New vs returning · 30 days
          </p>
          <p className="font-serif-display mt-3 text-3xl">{splitTotal}</p>
          <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-secondary">
            <div
              className="bg-primary"
              style={{ width: `${splitTotal ? (newUsers / splitTotal) * 100 : 0}%` }}
            />
            <div className="flex-1 bg-muted-foreground/40" />
          </div>
          <div className="mt-3 flex justify-between text-sm">
            <span className="text-muted-foreground">
              New <span className="text-foreground">{newUsers}</span>
            </span>
            <span className="text-muted-foreground">
              Returning <span className="text-foreground">{returningUsers}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Top pages */}
      <div className="mt-8 rounded-2xl border border-border bg-card shadow-card">
        <div className="border-b border-border px-6 py-5">
          <h2 className="font-serif-display text-lg">Top pages</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Most-opened pages over the last 30 days.
          </p>
        </div>
        <div className="p-6">
          {topPages.length === 0 ? (
            <p className="text-sm text-muted-foreground">No page views recorded in this period.</p>
          ) : (
            <ul className="divide-y divide-border">
              {topPages.map((page) => (
                <li key={page.path} className="flex items-center justify-between gap-4 py-3">
                  <span className="truncate text-sm">{page.path}</span>
                  <span className="shrink-0 text-sm text-muted-foreground">
                    {page.views} views
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
