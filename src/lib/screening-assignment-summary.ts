/** A track is an assigned screening scope, not a set of earmarked citation rows. */
export type TrackState = "active" | "paused" | "legacy-target" | "legacy-met" | "history";

export interface ScreeningTrack {
  key: string;
  title: string;
  detail: string;
  href: string;
  state: TrackState;
  target: number | null;
  completed: number;
  remaining: number | null;
  canStart: boolean;
}

export interface ScreeningAssignmentOverview {
  tracks: ScreeningTrack[];
  totalCompleted: number;
}

export function trackProgress(
  quota: { target: number | null; activeTrack: boolean | null } | null,
  completed: number,
  canReview: boolean,
): Pick<ScreeningTrack, "state" | "target" | "completed" | "remaining" | "canStart"> | null {
  if (!quota && completed === 0) return null;
  const target = quota?.target ?? null;
  const remaining = target === null ? null : Math.max(0, target - completed);
  let state: TrackState;
  if (!canReview || !quota || quota.activeTrack === false) state = "history";
  else if (target === 0) state = "paused";
  else if (quota.activeTrack === true) state = "active";
  else if (remaining === 0) state = "legacy-met";
  else state = "legacy-target";
  return {
    state,
    target,
    completed,
    remaining: state === "active" || state === "legacy-target" || state === "legacy-met" ? remaining : null,
    canStart: state === "active" || state === "legacy-target",
  };
}
