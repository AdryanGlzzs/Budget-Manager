import assert from "node:assert/strict";
import test from "node:test";
import { getEffectivePlan } from "./planEntitlement";

const now = new Date("2026-12-01T00:00:00.000Z");

test("keeps a cancelled paid plan effective through its paid period", () => {
  assert.equal(getEffectivePlan({
    plan: "Pro",
    status: "cancelled",
    currentPeriodEnd: new Date("2026-12-02T00:00:00.000Z"),
  }, now), "Pro");
});

test("falls back to Free when a paid plan expires or has an unknown plan", () => {
  assert.equal(getEffectivePlan({
    plan: "Business",
    status: "cancelled",
    currentPeriodEnd: now,
  }, now), "Free");
  assert.equal(getEffectivePlan({
    plan: "Enterprise",
    status: "active",
    currentPeriodEnd: null,
  }, now), "Free");
});
