CREATE TABLE "PooledScreeningSuggestion" (
    "poolId" TEXT NOT NULL,
    "citationGroupKey" CHAR(64) NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "rationale" TEXT NOT NULL,
    "modelVersion" TEXT NOT NULL,
    "sourceSnapshotAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PooledScreeningSuggestion_pkey" PRIMARY KEY ("poolId", "citationGroupKey"),
    CONSTRAINT "PooledScreeningSuggestion_score_check" CHECK ("score" BETWEEN 0 AND 100),
    CONSTRAINT "PooledScreeningSuggestion_poolId_fkey" FOREIGN KEY ("poolId")
        REFERENCES "GuidelineScreeningPool"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
