import assert from "node:assert/strict";
import test from "node:test";
import { SchemaUserSignUp } from "./UserMiddleware";

const signup = {
  name: "Ada Lovelace",
  email: "ada@example.com",
  password: "correct-horse-battery",
  confirmPassword: "correct-horse-battery",
  termsAccepted: true,
  privacyNoticeAcknowledged: true,
};

test("requires explicit terms acceptance and privacy notice acknowledgement", () => {
  assert.equal(SchemaUserSignUp.safeParse(signup).success, true);
  assert.equal(SchemaUserSignUp.safeParse({ ...signup, termsAccepted: false }).success, false);
  assert.equal(SchemaUserSignUp.safeParse({ ...signup, privacyNoticeAcknowledged: false }).success, false);
});

test("keeps optional marketing consent disabled unless explicitly selected", () => {
  const parsed = SchemaUserSignUp.safeParse(signup);
  assert.equal(parsed.success, true);
  if (parsed.success) assert.equal(parsed.data.marketingConsent, false);
});
