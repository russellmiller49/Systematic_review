"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Layers3, ListChecks, Settings } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, EmptyState, Skeleton } from "@/components/ui/misc";
import { PageHeader } from "@/components/layout/page-header";
import { StageQueue } from "./stage-queue";
import { AssignReviewersDialog } from "./assign-dialog";
import { QuotaAssignmentsDialog } from "./quota-assignments-dialog";
import { ManageAssignmentsDialog } from "./manage-assignments-dialog";
import { AdminScreeningOverview } from "./admin-screening-overview";
import { PrescreenPanel } from "./prescreen-panel";
import { KeywordToolbar } from "./keyword-toolbar";
import { ScreeningScopePanel } from "./scope-panel";
import {
  initialScreeningQueue,
  pooledScopeLabel,
  screeningQueueHref,
} from "@/lib/screening-scope";
import { PooledScreeningWorkspace } from "./pooled-screening-workspace";
import {
  STAGE_LABELS,
  UNMATCHED_KEYWORD_GROUP,
  type GuidelineScreeningConfiguration,
  type ProjectAiStatus,
  type ScreeningKeyword,
  type ScreeningStageSummary,
} from "./types";

// Roles holding `screening.configure` (permission matrix) — who may assign reviewers.
const CONFIGURE_ROLES = new Set(["OWNER", "ADMIN"]);

export function ScreeningWorkspace({ projectId }: { projectId: string }) {
  const [project, setProject] = useState<
    | {
        title: string;
        isGuideline: boolean;
        capabilities: string[];
        parentProject: { id: string; title: string } | null;
        screeningPoolMembership: {
          pool: { id: string; name: string; guidelineId: string };
        } | null;
        subProjects: {
          id: string;
          title: string;
          researchQuestion: string | null;
          status: string;
        }[];
      }
    | null
    | undefined
  >(undefined);

  useEffect(() => {
    let cancelled = false;
    setProject(undefined);
    api<NonNullable<typeof project>>(`/api/projects/${projectId}`)
      .then((response) => {
        if (!cancelled) setProject(response);
      })
      .catch(() => {
        if (!cancelled) setProject(null);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  if (project === undefined) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }
  if (project === null) {
    return (
      <EmptyState
        icon={ListChecks}
        title="Screening is unavailable"
        description="The project could not be loaded — check that you still have access."
      />
    );
  }
  if (project.isGuideline) {
    return (
      <GuidelineScreeningWorkspace
        key={projectId}
        guidelineId={projectId}
        guideline={project}
      />
    );
  }
  if (project.screeningPoolMembership) {
    const pool = project.screeningPoolMembership.pool;
    return (
      <EmptyState
        icon={Layers3}
        title={`Screen through “${pool.name}”`}
        description="This PICO is part of a combined title-and-abstract screening scope. Screen for relevance to any question in the configured pool, rather than this question alone. The combined workspace lists all included PICOs and their populations and eligibility criteria."
        action={
          <Link
            className={buttonVariants()}
            href={screeningQueueHref(pool.guidelineId, `pool:${pool.id}`)}
          >
            Open combined pool
          </Link>
        }
      />
    );
  }
  return <ProjectScreeningWorkspace key={projectId} projectId={projectId} />;
}

function GuidelineScreeningWorkspace({
  guidelineId,
  guideline,
}: {
  guidelineId: string;
  guideline: {
    title: string;
    capabilities: string[];
    subProjects: {
      id: string;
      title: string;
      researchQuestion: string | null;
      status: string;
    }[];
  };
}) {
  const [configuration, setConfiguration] = useState<
    GuidelineScreeningConfiguration | null | undefined
  >(undefined);
  const searchParams = useSearchParams();
  const requestedQueue = searchParams.get("queue");
  // The URL is the source of truth, including client navigation and browser history.
  const activeQueue = configuration
    ? initialScreeningQueue(
        requestedQueue,
        configuration.pool?.id ?? null,
        configuration.unpooledPicos.map((pico) => pico.id),
      )
    : null;
  const invalidEntry =
    configuration && requestedQueue !== null && activeQueue === null;
  const canConfigure = guideline.capabilities.includes("screening.configure");

  useEffect(() => {
    let cancelled = false;
    api<GuidelineScreeningConfiguration>(
      `/api/projects/${guidelineId}/screening/pool`,
    )
      .then((response) => {
        if (cancelled) return;
        setConfiguration(response);
      })
      .catch(() => {
        if (!cancelled) setConfiguration(null);
      });
    return () => {
      cancelled = true;
    };
  }, [guidelineId]);

  function chooseQueue(queue: string) {
    window.history.pushState(null, "", screeningQueueHref(guidelineId, queue));
  }

  const selectedPico = configuration?.unpooledPicos.find(
    (pico) => activeQueue === `pico:${pico.id}`,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Abstract screening"
        description="Select the screening scope assigned by your review lead. Working-group membership and article provenance do not define screening scope."
      />

      {invalidEntry && (
        <Alert variant="warning">
          The queue in this link is no longer configured. Confirm your
          assignment with the review lead and choose the correct scope below.
        </Alert>
      )}
      {configuration === undefined ? (
        <Skeleton className="h-36 w-full" />
      ) : configuration === null ? (
        <Alert variant="error">
          The guideline screening configuration could not be loaded.
        </Alert>
      ) : configuration.pool || configuration.unpooledPicos.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Screening queues</CardTitle>
            <CardDescription>
              Pool membership is set by an Owner or Admin. Selecting a queue
              here never changes which PICOs are combined.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {configuration.pool && (
              <Button
                variant={
                  activeQueue === `pool:${configuration.pool.id}`
                    ? "default"
                    : "outline"
                }
                aria-pressed={activeQueue === `pool:${configuration.pool.id}`}
                className="h-auto whitespace-normal text-left"
                onClick={() => chooseQueue(`pool:${configuration.pool!.id}`)}
              >
                <Layers3 /> Screen {pooledScopeLabel(configuration.pool.picos)}{" "}
                · {configuration.pool.name}
                <Badge variant="secondary">Combined</Badge>
              </Button>
            )}
            {configuration.unpooledPicos.map((pico) => (
              <Button
                key={pico.id}
                variant={
                  activeQueue === `pico:${pico.id}` ? "default" : "outline"
                }
                aria-pressed={activeQueue === `pico:${pico.id}`}
                className="h-auto whitespace-normal text-left"
                onClick={() => chooseQueue(`pico:${pico.id}`)}
              >
                Screen PICO {pico.picoNumber} only · {pico.title}
              </Button>
            ))}
          </CardContent>
        </Card>
      ) : (
        <EmptyState
          icon={ListChecks}
          title="No PICO screening queues yet"
          description="Add PICO questions to this guideline before assigning abstract screening."
        />
      )}

      {configuration?.pool && (
        <Link className={buttonVariants({ variant: "outline" })}
          href={`/projects/${guidelineId}/screening/pooled/conflicts?poolId=${encodeURIComponent(configuration.pool.id)}`}>
          Open pooled abstract adjudication
        </Link>
      )}

      {configuration && !configuration.pool && canConfigure && (
        <Alert>
          No combined pool is configured. Create and name one in{" "}
          <Link
            className="font-medium underline"
            href={`/projects/${guidelineId}/settings`}
          >
            guideline Settings
          </Link>
          , or keep every PICO as an individual queue.
        </Alert>
      )}

      {configuration?.pool &&
        activeQueue === `pool:${configuration.pool.id}` && (
          <PooledScreeningWorkspace
            key={configuration.pool.id}
            guidelineId={guidelineId}
            guideline={guideline}
            pool={configuration.pool}
            showHeader={false}
          />
        )}
      {selectedPico && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Badge variant="secondary">Individual PICO</Badge>
            <span className="text-sm font-medium">
              PICO {selectedPico.picoNumber} only · {selectedPico.title}
            </span>
          </div>
          <ProjectScreeningWorkspace
            key={selectedPico.id}
            projectId={selectedPico.id}
            initialStage="TITLE_ABSTRACT"
            showHeader={false}
          />
        </div>
      )}
      {configuration && canConfigure && (
        <div className="flex justify-end">
          <Link
            className={buttonVariants({ variant: "outline", size: "sm" })}
            href={`/projects/${guidelineId}/settings`}
          >
            <Settings /> Manage combined pool
          </Link>
        </div>
      )}
    </div>
  );
}

function ProjectScreeningWorkspace({
  projectId,
  showHeader = true,
  initialStage,
}: {
  projectId: string;
  showHeader?: boolean;
  initialStage?: ScreeningStageSummary["type"];
}) {
  const [stages, setStages] = useState<ScreeningStageSummary[] | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [canConfigure, setCanConfigure] = useState(false);
  const [assignableProjectId, setAssignableProjectId] = useState<string | null>(null);
  const [prescreenProjectId, setPrescreenProjectId] = useState<string | null>(null);
  const [canManageKeywords, setCanManageKeywords] = useState(false);
  const [ai, setAi] = useState<ProjectAiStatus | null>(null);
  const [keywords, setKeywords] = useState<ScreeningKeyword[] | null>(null);
  const [keywordGroup, setKeywordGroup] = useState("ALL");
  const [highlightsEnabled, setHighlightsEnabled] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [stageReloadKey, setStageReloadKey] = useState(0);

  const loadKeywords = useCallback(async () => {
    try {
      const next = await api<ScreeningKeyword[]>(
        `/api/projects/${projectId}/screening/keywords`,
      );
      setKeywords(next);
      setKeywordGroup((current) =>
        current === "ALL" ||
        current === UNMATCHED_KEYWORD_GROUP ||
        next.some((keyword) => keyword.id === current)
          ? current
          : "ALL",
      );
    } catch {
      setKeywords([]);
    }
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    api<ScreeningStageSummary[]>(`/api/projects/${projectId}/screening/stages`)
      .then((s) => {
        if (cancelled) return;
        setStages(s);
        setActiveId((cur) => cur ?? s.find((stage) => stage.type === initialStage)?.id ?? s[0]?.id ?? null);
      })
      .catch((err) => {
        if (cancelled) return;
        toast.error(
          err instanceof ApiError
            ? err.message
            : "Failed to load screening stages",
        );
        setStages([]);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, stageReloadKey, initialStage]);

  useEffect(() => {
    void loadKeywords();
    const saved = window.localStorage.getItem(
      `synthesis:keyword-highlights:${projectId}`,
    );
    if (saved !== null) setHighlightsEnabled(saved !== "false");
  }, [loadKeywords, projectId]);

  function refreshAssignments() {
    setStageReloadKey((key) => key + 1);
    setReloadKey((key) => key + 1);
  }

  useEffect(() => {
    let cancelled = false;
    api<{ myRoles: string[]; capabilities: string[]; ai: ProjectAiStatus }>(
      `/api/projects/${projectId}`,
    )
      .then((p) => {
        if (cancelled) return;
        setCanConfigure(p.myRoles.some((r) => CONFIGURE_ROLES.has(r)));
        setAssignableProjectId(p.capabilities.includes("screening.assign") ? projectId : null);
        setPrescreenProjectId(p.capabilities.includes("screening.prescreen") ? projectId : null);
        setCanManageKeywords(p.capabilities.includes("screening.decide"));
        setAi(p.ai);
      })
      .catch(() => {
        if (cancelled) return;
        setCanConfigure(false);
        setAssignableProjectId(null);
        setPrescreenProjectId(null);
        setCanManageKeywords(false);
        setAi(null);
      });
    return () => { cancelled = true; };
  }, [projectId]);

  function changeHighlightsEnabled(enabled: boolean) {
    setHighlightsEnabled(enabled);
    window.localStorage.setItem(
      `synthesis:keyword-highlights:${projectId}`,
      String(enabled),
    );
  }

  return (
    <div>
      {showHeader && (
        <PageHeader
          title="Screening"
          description="Choose from your available articles — press ? for keyboard shortcuts."
        />
      )}

      <div className="my-4">
        <ScreeningScopePanel projectId={projectId} />
      </div>
      {stages === null ? (
        <div className="space-y-4">
          <Skeleton className="h-9 w-72" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-80 w-full" />
        </div>
      ) : stages.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="Screening is unavailable"
          description="The screening stages could not be loaded — check that you still have access to this project."
        />
      ) : (
        <Tabs value={activeId ?? undefined} onValueChange={setActiveId}>
          <TabsList>
            {stages.map((stage) => (
              <TabsTrigger key={stage.id} value={stage.id}>
                {STAGE_LABELS[stage.type]}
              </TabsTrigger>
            ))}
          </TabsList>
          {stages.map((stage) => (
            <TabsContent key={stage.id} value={stage.id} className="space-y-6">
              <StageStrip
                projectId={projectId}
                stage={stage}
                canAssign={assignableProjectId === projectId}
                onAssignmentsChanged={refreshAssignments}
              />
              {stage.type === "TITLE_ABSTRACT" &&
                prescreenProjectId === projectId &&
                ai?.enabled && (
                  <PrescreenPanel
                    projectId={projectId}
                    stage={stage}
                    ai={ai}
                    onStageChanged={(patch) =>
                      setStages(
                        (prev) =>
                          prev?.map((s) =>
                            s.id === stage.id ? { ...s, ...patch } : s,
                          ) ?? prev,
                      )
                    }
                    onSuggestionsChanged={() => setReloadKey((k) => k + 1)}
                  />
                )}
              <KeywordToolbar
                projectId={projectId}
                keywords={keywords}
                canManage={canManageKeywords}
                highlightsEnabled={highlightsEnabled}
                keywordGroup={keywordGroup}
                onHighlightsEnabledChange={changeHighlightsEnabled}
                onKeywordGroupChange={setKeywordGroup}
                onKeywordsChanged={loadKeywords}
              />
              <Tabs defaultValue="my-screening">
                <TabsList>
                  <TabsTrigger value="my-screening">My screening</TabsTrigger>
                  {canConfigure && (
                    <TabsTrigger value="admin-view">Admin view</TabsTrigger>
                  )}
                </TabsList>
                <TabsContent value="my-screening" className="pt-3">
                  <StageQueue
                    key={`${stage.id}:${reloadKey}:${keywordGroup}`}
                    projectId={projectId}
                    stage={stage}
                    keywords={keywords ?? []}
                    highlightsEnabled={highlightsEnabled}
                    keywordGroup={keywordGroup}
                  />
                </TabsContent>
                {canConfigure && (
                  <TabsContent value="admin-view" className="pt-3">
                    <AdminScreeningOverview
                      key={`${stage.id}:admin:${reloadKey}:${keywordGroup}`}
                      projectId={projectId}
                      stage={stage}
                      keywords={keywords ?? []}
                      highlightsEnabled={highlightsEnabled}
                      keywordGroup={keywordGroup}
                    />
                  </TabsContent>
                )}
              </Tabs>
            </TabsContent>
          ))}
        </Tabs>
      )}
    </div>
  );
}

// Stage configuration badges + team-level progress (my personal progress lives in the queue).
function StageStrip({
  projectId,
  stage,
  canAssign,
  onAssignmentsChanged,
}: {
  projectId: string;
  stage: ScreeningStageSummary;
  canAssign: boolean;
  onAssignmentsChanged: () => void;
}) {
  const p = stage.progress;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-border bg-card px-4 py-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="secondary">
          {stage.reviewersPerCitation === 1
            ? "Single reviewer"
            : `Dual review · ${stage.reviewersPerCitation} per citation`}
        </Badge>
        <Badge variant={stage.blinded ? "default" : "muted"}>
          {stage.blinded ? "Blinded" : "Unblinded"}
        </Badge>
        {stage.maybeGeneratesConflict && (
          <Badge variant="maybe">Maybe raises conflicts</Badge>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-xs text-muted-foreground">
          Team: {p.decidedCitations} of {p.assignedCitations} citations decided
          · {p.results.included} included · {p.results.excluded} excluded ·{" "}
          {p.openConflicts > 0 ? (
            <Link
              href={`/projects/${projectId}/conflicts`}
              className="font-medium text-foreground underline-offset-2 hover:underline"
            >
              {p.openConflicts} open conflict{p.openConflicts === 1 ? "" : "s"}
            </Link>
          ) : (
            "no open conflicts"
          )}
        </p>
        {canAssign && (
          <div className="flex flex-wrap gap-2">
            {stage.type === "TITLE_ABSTRACT" &&
              stage.reviewersPerCitation === 2 && (
                <QuotaAssignmentsDialog
                  endpoint={`/api/projects/${projectId}/screening/stages/${stage.id}/quotas`}
                  onSaved={onAssignmentsChanged}
                />
              )}
            <details className="relative">
              <summary className="cursor-pointer rounded-md border border-border px-3 py-2 text-xs text-muted-foreground">
                Fixed citation allocations
              </summary>
              <div className="mt-2 flex flex-wrap gap-2">
                <ManageAssignmentsDialog
                  projectId={projectId}
                  stage={stage}
                  onAssignmentsChanged={onAssignmentsChanged}
                />
                <AssignReviewersDialog
                  projectId={projectId}
                  stage={stage}
                  onAssigned={onAssignmentsChanged}
                />
              </div>
            </details>
          </div>
        )}
      </div>
    </div>
  );
}
