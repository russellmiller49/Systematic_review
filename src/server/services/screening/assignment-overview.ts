import { prisma } from "@/server/db";
import type { Ctx } from "@/server/auth/session";
import { can, getMembership } from "@/server/permissions";
import { pooledScopeLabel, screeningQueueHref } from "@/lib/screening-scope";
import {
  trackProgress,
  type ScreeningAssignmentOverview,
  type ScreeningTrack,
} from "@/lib/screening-assignment-summary";
import { getGuidelineScreeningConfiguration } from "./pooled";
import { completedByReviewer, type QuotaScope } from "./quotas";

interface TrackScope {
  key: string;
  title: string;
  detail: string;
  quotaScope: QuotaScope;
  projectIds: string[];
}

/** The caller sees only their own progress, never another reviewer's targets or decisions. */
export async function getScreeningAssignmentOverview(
  ctx: Ctx,
  guidelineId: string,
): Promise<ScreeningAssignmentOverview> {
  const [configuration, guidelineGrant] = await Promise.all([
    getGuidelineScreeningConfiguration(ctx, guidelineId),
    getMembership(ctx.userId, guidelineId),
  ]);
  const { pool, unpooledPicos } = configuration;
  const [stages, grants] = await Promise.all([
    prisma.screeningStage.findMany({
      where: {
        projectId: { in: unpooledPicos.map((pico) => pico.id) },
        type: "TITLE_ABSTRACT",
      },
      select: { id: true, projectId: true },
    }),
    Promise.all(
      configuration.allPicos.map(async (pico) => [
        pico.id,
        await getMembership(ctx.userId, pico.id),
      ] as const),
    ),
  ]);
  const membership = new Map(grants);
  const canReview = (id: string) => {
    const grant = membership.get(id);
    return !!grant && can(grant.roles, "screening.decide");
  };
  const scopes: TrackScope[] = unpooledPicos.flatMap((pico) => {
    const stage = stages.find((row) => row.projectId === pico.id);
    return stage
      ? [{
          key: `pico:${pico.id}`,
          title: `PICO ${pico.picoNumber} only`,
          detail: pico.title,
          quotaScope: { stageId: stage.id },
          projectIds: [pico.id],
        }]
      : [];
  });
  if (pool?.picos.length) {
    scopes.push({
      key: `pool:${pool.id}`,
      title: pooledScopeLabel(pool.picos),
      detail: "Combined title and abstract screening",
      quotaScope: { poolId: pool.id },
      projectIds: pool.picos.map((pico) => pico.id),
    });
  }

  const items = await Promise.all(scopes.map(async (scope) => {
    const [quota, decisions] = await Promise.all([
      prisma.screeningQuota.findFirst({
        where: { ...scope.quotaScope, reviewerId: ctx.userId },
        select: { target: true, activeTrack: true },
      }),
      completedByReviewer(prisma, scope.quotaScope, ctx.userId),
    ]);
    const completed = decisions.get(ctx.userId) ?? 0;
    // Earlier work remains part of the aggregate after reassignment, but
    // do not expose queue details or launch links after loss of access.
    const hasScopeAccess = scope.projectIds.every((id) => membership.has(id) && !!membership.get(id));
    const progress = hasScopeAccess
      ? trackProgress(quota, completed, scope.projectIds.every(canReview) &&
          (!scope.key.startsWith("pool:") || (!!guidelineGrant && can(guidelineGrant.roles, "screening.decide"))))
      : null;
    const track: ScreeningTrack | null = progress
      ? {
          key: scope.key,
          title: scope.title,
          detail: scope.detail,
          href: screeningQueueHref(guidelineId, scope.key),
          ...progress,
        }
      : null;
    return { track, completed };
  }));
  // A PICO outside the pool has its own review decisions. Inside the pool
  // completedByReviewer collapses linked citation records to one abstract.
  return {
    tracks: items.flatMap(({ track }) => track ? [track] : []),
    totalCompleted: items.reduce((sum, { completed }) => sum + completed, 0),
  };
}
