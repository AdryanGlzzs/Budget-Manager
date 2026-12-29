import assert from "node:assert/strict";
import test from "node:test";
import { hashSessionToken, sessionMatchesClaims } from "./sessionAuth";

test("hashes session tokens without retaining the original token", () => {
  const token = "opaque-access-token";
  assert.notEqual(hashSessionToken(token), token);
  assert.equal(hashSessionToken(token), hashSessionToken(token));
  assert.notEqual(hashSessionToken(token), hashSessionToken("different-token"));
});

test("accepts only active sessions owned by the token user and tenant", () => {
  const session = {
    userId: "user-1",
    user: { tenantId: "tenant-1" },
  };

  assert.equal(sessionMatchesClaims(session, { userId: "user-1", tenantId: "tenant-1" }), true);
  assert.equal(sessionMatchesClaims(null, { userId: "user-1", tenantId: "tenant-1" }), false);
  assert.equal(sessionMatchesClaims(session, { userId: "user-2", tenantId: "tenant-1" }), false);
  assert.equal(sessionMatchesClaims(session, { userId: "user-1", tenantId: "tenant-2" }), false);
});
