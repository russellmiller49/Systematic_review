"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { buttonVariants } from "@/components/ui/button";
import { Alert, Skeleton } from "@/components/ui/misc";
import type { ScreeningAssignmentOverview, TrackState } from "@/lib/screening-assignment-summary";

const STATUS: Record<TrackState, string> = {
  active: "Assigned",
  "legacy-target": "Saved quota · track not confirmed",
  "legacy-met": "Saved goal met · track not confirmed",
  paused: "Paused",
  history: "Earlier work",
};

export function MyScreeningAssignments({ guidelineId }: { guidelineId: string }) {
  const [overview, setOverview] = useState<ScreeningAssignmentOverview>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let current = true;
    api<ScreeningAssignmentOverview>(`/api/projects/${guidelineId}/screening/my-assignments`)
      .then((data) => { if (current) setOverview(data); })
      .catch(() => { if (current) setError(true); });
    return () => { current = false; };
  }, [guidelineId]);

  const current = overview?.tracks.filter((track) =>
    track.state === "active" || track.state === "legacy-target" || track.state === "paused",
  ) ?? [];
  const previous = overview?.tracks.filter((track) =>
    track.state === "history" || track.state === "legacy-met",
  ) ?? [];
  const queueLink = `/projects/${guidelineId}/screening`;
  return (
    <section id="my-screening" aria-labelledby="my-screening-heading" className="scroll-mt-4 space-y-3">
      <h2 id="my-screening-heading" className="text-lg font-medium">My screening</h2>
      <p className="text-sm text-muted-foreground">
        Your title and abstract screening tracks and review progress. Fixed citation
        allocations do not determine your current track.
      </p>
      {error ? (
        <Alert variant="error">Could not load your screening tracks. You can still open Screening queues.</Alert>
      ) : !overview ? (
        <Skeleton className="h-20" />
      ) : (
        <>
          <p className="text-sm">
            <strong>{overview.totalCompleted.toLocaleString()} completed {overview.totalCompleted === 1 ? "review" : "reviews"}</strong> across
            tracks, including earlier work. Each combined-pool abstract counts once.
          </p>
          {current.length ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {current.map((track) => (
                <div key={track.key} className="min-w-0 space-y-2 rounded-lg border bg-card p-4">
                  <p className="text-xs text-muted-foreground">{STATUS[track.state]}</p>
                  <h3 className="font-semibold">{track.title}</h3>
                  <p className="break-words text-sm">{track.detail}</p>
                  <p className="text-sm">
                    {track.completed.toLocaleString()} completed
                    {track.target !== null && track.target > 0 && <> · {track.target.toLocaleString()} saved track target</>}
                    {track.remaining !== null && <> · {track.remaining.toLocaleString()} remaining to track target</>}
                    {track.target === null && track.canStart && <> · no numerical target</>}
                  </p>
                  {track.canStart && (
                    <Link href={track.href} className={buttonVariants({ size: "sm" })}
                      aria-label={`${track.completed ? "Continue" : "Start"} ${track.title}`}>
                      {track.completed ? "Continue screening" : "Start screening"}
                    </Link>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm">No current screening track is confirmed here. If you are expected to review, check with your review lead.</p>
          )}
          {!!previous.length && (
            <div className="rounded-lg border p-4">
              <h3 className="text-sm font-medium">Earlier work or met goals</h3>
              <ul className="mt-2 space-y-1 text-sm">
                {previous.map((track) => (
                  <li key={track.key}>
                    {track.title}: {track.completed.toLocaleString()} completed · {STATUS[track.state]}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
      <Link href={queueLink} className="text-sm font-medium text-primary hover:underline">Open Screening queues</Link>
    </section>
  );
}
