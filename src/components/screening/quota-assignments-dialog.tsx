"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, apiPut, ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Alert, Skeleton, Spinner } from "@/components/ui/misc";
import type { ReviewerQuota } from "./types";

type Reviewer = {
  id: string;
  name: string;
  email: string;
  quota: (ReviewerQuota & { activeTrack?: boolean | null }) | null;
};

export function QuotaAssignmentsDialog({
  endpoint,
  onSaved,
}: {
  endpoint: string;
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [reviewers, setReviewers] = useState<Reviewer[] | null>(null);
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [routing, setRouting] = useState<Record<string, "active" | "history" | "legacy">>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [commonTarget, setCommonTarget] = useState("200");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setReviewers(null);
    setError(null);
    api<{ reviewers: Reviewer[] }>(endpoint)
      .then((result) => {
        if (cancelled) return;
        setReviewers(result.reviewers);
        setTargets(
          Object.fromEntries(
            result.reviewers.map((r) => [
              r.id,
              r.quota?.target === null
                ? "none"
                : String(r.quota?.target ?? 200),
            ]),
          ),
        );
        setRouting(Object.fromEntries(result.reviewers.map((reviewer) => [
          reviewer.id,
          reviewer.quota?.activeTrack === true ? "active"
            : reviewer.quota?.activeTrack === false ? "history" : "legacy",
        ])));
        setSelected(
          new Set(result.reviewers.filter((r) => r.quota).map((r) => r.id)),
        );
      })
      .catch((err) => {
        if (!cancelled)
          setError(
            err instanceof ApiError
              ? err.message
              : "Unable to load reviewer quotas",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [endpoint, open]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await apiPut(endpoint, {
        reviewers: [...selected].map((reviewerId) => ({
          reviewerId,
          activeTrack: routing[reviewerId] === "active" ? true
            : routing[reviewerId] === "history" ? false : null,
          target:
            targets[reviewerId] === "none" ? null : Number(targets[reviewerId]),
        })),
      });
      toast.success("Reviewer quotas saved");
      setOpen(false);
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to save quotas");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Reviewer quotas
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Reviewer quotas</DialogTitle>
          <DialogDescription>
            Assign a target number of abstracts to each reviewer. Reviewers can
            choose any available abstract; each abstract accepts two independent
            reviews.
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Existing completed reviews count toward the target. Each combined-pool
          abstract counts once. Positive targets are progress goals; reviewers
          can choose Continue screening after reaching them. Choose No target
          for reviews without a numerical goal. Set a target to 0 to pause new
          reviews. Unselected reviewers keep their current targets. Track routing
          controls what appears in My screening, not access or citation allocations.
          Use History only for a previous track; it preserves earned credit. A
          target of 0 still pauses the queue.
        </p>
        {error && <Alert variant="error">{error}</Alert>}
        {!reviewers ? (
          !error && <Skeleton className="h-40" />
        ) : (
          <form onSubmit={save} className="space-y-4">
            <div className="flex flex-wrap items-end gap-2">
              <label className="space-y-1 text-sm">
                Target for selected reviewers
                <Input
                  aria-label="Target for selected reviewers"
                  type="number"
                  min={0}
                  max={1000000}
                  step={1}
                  value={commonTarget}
                  onChange={(e) => setCommonTarget(e.target.value)}
                  className="w-32"
                />
              </label>
              <Button
                variant="outline"
                onClick={() =>
                  setTargets((previous) => ({
                    ...previous,
                    ...Object.fromEntries(
                      [...selected].map((id) => [id, commonTarget]),
                    ),
                  }))
                }
              >
                Apply target
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  setTargets((previous) => ({
                    ...previous,
                    ...Object.fromEntries(
                      [...selected].map((id) => [id, "none"]),
                    ),
                  }))
                }
              >
                No target
              </Button>
              <Button
                variant="ghost"
                onClick={() => setSelected(new Set(reviewers.map((r) => r.id)))}
              >
                Select all
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left">
                    <th className="p-2">Reviewer</th>
                    <th className="p-2">Target</th>
                    <th className="p-2">Track routing</th>
                    <th className="p-2">Completed</th>
                    <th className="p-2">Remaining</th>
                  </tr>
                </thead>
                <tbody>
                  {reviewers.map((reviewer) => (
                    <tr key={reviewer.id} className="border-b">
                      <td className="p-2">
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={selected.has(reviewer.id)}
                            onChange={(e) =>
                              setSelected((previous) => {
                                const next = new Set(previous);
                                if (e.target.checked) next.add(reviewer.id);
                                else next.delete(reviewer.id);
                                return next;
                              })
                            }
                          />
                          <span>
                            {reviewer.name}
                            <span className="block text-xs text-muted-foreground">
                              {reviewer.email}
                            </span>
                          </span>
                        </label>
                      </td>
                      <td className="p-2">
                        <Input
                          aria-label={`Target for ${reviewer.name}`}
                          className="w-24"
                          type="number"
                          min={0}
                          max={1000000}
                          step={1}
                          required={
                            selected.has(reviewer.id) &&
                            targets[reviewer.id] !== "none"
                          }
                          disabled={
                            !selected.has(reviewer.id) ||
                            targets[reviewer.id] === "none"
                          }
                          value={
                            targets[reviewer.id] === "none"
                              ? ""
                              : (targets[reviewer.id] ?? "")
                          }
                          onChange={(e) =>
                            setTargets((previous) => ({
                              ...previous,
                              [reviewer.id]: e.target.value,
                            }))
                          }
                        />
                        <label className="mt-1 flex items-center gap-1 text-xs">
                          <input
                            type="checkbox"
                            aria-label={`No target for ${reviewer.name}`}
                            checked={targets[reviewer.id] === "none"}
                            disabled={!selected.has(reviewer.id)}
                            onChange={(e) =>
                              setTargets((previous) => ({
                                ...previous,
                                [reviewer.id]: e.target.checked
                                  ? "none"
                                  : "200",
                              }))
                            }
                          />
                          No target
                        </label>
                      </td>
                      <td className="p-2">
                        <select
                          aria-label={`Track routing for ${reviewer.name}`}
                          className="rounded border border-input bg-background px-2 py-1"
                          disabled={!selected.has(reviewer.id)}
                          value={routing[reviewer.id] ?? "legacy"}
                          onChange={(event) => {
                            const value = event.target.value;
                            if (value !== "active" && value !== "history" && value !== "legacy") return;
                            setRouting((previous) => ({ ...previous, [reviewer.id]: value }));
                          }}
                        >
                          <option value="legacy">Use saved target</option>
                          <option value="active">Active track</option>
                          <option value="history">History only</option>
                        </select>
                      </td>
                      <td className="p-2">
                        {reviewer.quota?.completed ?? "—"}
                      </td>
                      <td className="p-2">
                        {reviewer.quota?.remaining === null
                          ? "No limit"
                          : (reviewer.quota?.remaining ?? "—")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-sm text-muted-foreground">
              {selected.size} selected · total target{" "}
              {[...selected]
                .reduce((sum, id) => sum + (Number(targets[id]) || 0), 0)
                .toLocaleString()}{" "}
              targeted reviews;{" "}
              {[...selected].filter((id) => targets[id] === "none").length}{" "}
              without a target. For 1,000 abstracts, dual review needs 2,000
              reviews (for example, 10 reviewers × 200).
            </p>
            <DialogFooter>
              <Button type="submit" disabled={busy || selected.size === 0}>
                {busy && <Spinner />}Save quotas
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
