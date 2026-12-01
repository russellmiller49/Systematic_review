import { createHash } from "node:crypto";

// Match the complete set of citation copies and their evidence versions. A group
// changed by a citation edit, import, or merge can be screened without a stale score.
export function pooledLikelihoodKey(
  group: readonly { id: string; updatedAt: Date }[],
): string {
  const versions = group
    .map(({ id, updatedAt }) => [id, updatedAt.toISOString()] as const)
    .sort(([a], [b]) => a.localeCompare(b));
  return createHash("sha256").update(JSON.stringify(versions)).digest("hex");
}
