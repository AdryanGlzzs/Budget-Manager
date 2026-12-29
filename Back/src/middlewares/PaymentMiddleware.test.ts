import assert from "node:assert/strict";
import test from "node:test";
import { paymentSchema } from "./PaymentMiddleware";

const validCheckout = {
  payerFirstName: "Ada",
  payerLastName: "Lovelace",
  email: "ada@example.com",
  identificationType: "CPF",
  identificationNumber: "12345678901",
  planName: "Pro",
  billingCycle: "monthly",
};

test("validates the plan and billing cycle and defaults to recurring", () => {
  const parsed = paymentSchema.safeParse(validCheckout);
  assert.equal(parsed.success, true);
  if (parsed.success) assert.equal(parsed.data.recurring, true);
});

test("rejects unknown plans and billing cycles", () => {
  assert.equal(paymentSchema.safeParse({ ...validCheckout, planName: "Premium" }).success, false);
  assert.equal(paymentSchema.safeParse({ ...validCheckout, billingCycle: "weekly" }).success, false);
});
