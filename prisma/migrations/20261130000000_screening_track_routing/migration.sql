-- A null flag preserves legacy targets without assuming which completed quotas
-- still represent active routing. Existing review decisions are untouched.
ALTER TABLE "ScreeningQuota" ADD COLUMN "activeTrack" BOOLEAN;
