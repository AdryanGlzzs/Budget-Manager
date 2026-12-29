import assert from "node:assert/strict";
import test from "node:test";
import { getPrivacyRetentionCutoffs } from "./privacyRetention";

test("computes retention deadlines for delivery logs and expired auth sessions", () => {
  const now = new Date("2026-12-29T12:00:00.000Z");
  const cutoffs = getPrivacyRetentionCutoffs(now);

  assert.equal(cutoffs.emailLogsBefore.toISOString(), "2026-09-30T12:00:00.000Z");
  assert.equal(cutoffs.sessionsBefore.toISOString(), "2026-12-22T12:00:00.000Z");
});
