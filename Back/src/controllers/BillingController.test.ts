import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { InvalidWebhookSignatureError, WebhookSignatureValidator } from "mercadopago";

test("validates Mercado Pago webhook signatures and rejects a tampered data ID", () => {
  const secret = "local-test-secret";
  const timestamp = String(Math.floor(Date.now() / 1000));
  const dataId = "payment-123";
  const requestId = "request-456";
  const manifest = `id:${dataId};request-id:${requestId};ts:${timestamp};`;
  const digest = createHmac("sha256", secret).update(manifest).digest("hex");
  const options = {
    xSignature: `ts=${timestamp},v1=${digest}`,
    xRequestId: requestId,
    dataId,
    secret,
  };

  assert.doesNotThrow(() => WebhookSignatureValidator.validate(options));
  assert.throws(
    () => WebhookSignatureValidator.validate({ ...options, dataId: "other-payment" }),
    InvalidWebhookSignatureError,
  );
});
