import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRealtimeAnalytics } from "@/lib/queries";

// ============================================================
// LIVE CARD (stage 30 — who's on the site right now)
// Polls the ga-stats realtime branch every minute while this
// page is open; stops polling on error (e.g. function not
// redeployed with realtime mode yet).
// ============================================================

export function LiveCard() {
  const live = useRealtimeAnalytics();

  if (live.isPending) {
    return (
      <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
        <Skeleton className="h-4 w-28" />
        <div className="mt-4 flex gap-10">
          <Skeleton className="h-9 w-16" />
          <Skeleton className="h-9 w-16" />
        </div>
      </div>
    );
  }

  if (live.isError) {
    return (
      <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] tracking-widest-plus uppercase text-muted-foreground">
              Live now
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              {live.error instanceof Error
                ? live.error.message
                : "Couldn't load live visitors."}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={() => void live.refetch()}
          >
            <RefreshCw size={14} className="mr-2" />
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const { active, views, events, places } = live.data;

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-[11px] tracking-widest-plus uppercase text-muted-foreground">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
          </span>
          Live now
        </p>
        <p className="text-xs text-muted-foreground">refreshes every minute</p>
      </div>

      <div className="mt-4 flex flex-wrap gap-10">
        <div>
          <p className="font-serif-display text-3xl">{active}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {active === 1 ? "visitor on the site" : "visitors on the site"}
          </p>
        </div>
        <div>
          <p className="font-serif-display text-3xl">{views}</p>
          <p className="mt-1 text-sm text-muted-foreground">page views recently</p>
        </div>
      </div>

      {active === 0 && events.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">No one on the site right now.</p>
      ) : (
        (events.length > 0 || places.length > 0) && (
          <div className="mt-5 grid grid-cols-1 gap-6 border-t border-border pt-4 sm:grid-cols-2">
            {events.length > 0 && (
              <div>
                <p className="text-[11px] tracking-widest-plus uppercase text-muted-foreground">
                  Happening now
                </p>
                <ul className="mt-2 space-y-1.5">
                  {events.map((event) => (
                    <li
                      key={event.name}
                      className="flex items-center justify-between gap-4 text-sm"
                    >
                      <span className="truncate text-muted-foreground">{event.name}</span>
                      <span>{event.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {places.length > 0 && (
              <div>
                <p className="text-[11px] tracking-widest-plus uppercase text-muted-foreground">
                  Where
                </p>
                <ul className="mt-2 space-y-1.5">
                  {places.map((place) => (
                    <li
                      key={`${place.device}-${place.country}`}
                      className="flex items-center justify-between gap-4 text-sm"
                    >
                      <span className="truncate capitalize text-muted-foreground">
                        {place.device} · {place.country}
                      </span>
                      <span>{place.users}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
}
