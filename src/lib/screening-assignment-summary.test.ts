import { describe, expect, it } from "vitest";
import { trackProgress } from "./screening-assignment-summary";

describe("reviewer track status", () => {
  it("retains earlier work without claiming the prior track is active", () => {
    expect(trackProgress({ target: 200, activeTrack: false }, 200, true)).toMatchObject({
      state: "history", completed: 200, canStart: false, remaining: null,
    });
  });

  it("keeps explicitly assigned tracks available after their target", () => {
    expect(trackProgress({ target: 400, activeTrack: true }, 410, true)).toMatchObject({
      state: "active", completed: 410, canStart: true, remaining: 0,
    });
  });

  it("does not infer confirmed routing from ambiguous legacy targets", () => {
    expect(trackProgress({ target: 200, activeTrack: null }, 200, true)).toMatchObject({
      state: "legacy-met", canStart: false,
    });
    expect(trackProgress({ target: 200, activeTrack: null }, 150, true)).toMatchObject({
      state: "legacy-target", canStart: true, remaining: 50,
    });
  });

  it("distinguishes a pause, unlimited target, missing quota, and removed access", () => {
    expect(trackProgress({ target: 0, activeTrack: true }, 0, true)).toMatchObject({
      state: "paused", canStart: false,
    });
    expect(trackProgress({ target: null, activeTrack: true }, 0, true)).toMatchObject({
      state: "active", remaining: null, canStart: true,
    });
    expect(trackProgress(null, 0, true)).toBeNull();
    expect(trackProgress(null, 8, true)).toMatchObject({ state: "history", completed: 8 });
    expect(trackProgress({ target: 200, activeTrack: true }, 100, false)).toMatchObject({
      state: "history", canStart: false,
    });
  });
});
