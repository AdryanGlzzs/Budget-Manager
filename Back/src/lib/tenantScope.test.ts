import assert from "node:assert/strict";
import test from "node:test";
import { scopeTenantQuery } from "./tenantScope";

test("scopes unique reads, updates, and deletes to the current tenant", () => {
  for (const operation of ["findUnique", "update", "delete"]) {
    const args = scopeTenantQuery(
      "Transaction",
      operation,
      { where: { id: "record-id", tenantId: "attacker-tenant" } },
      "current-tenant",
    );

    assert.deepEqual(args.where, { id: "record-id", tenantId: "current-tenant" });
  }
});

test("pins upsert lookup and both write branches to the current tenant", () => {
  const args = scopeTenantQuery(
    "Budget",
    "upsert",
    {
      where: { id: "record-id" },
      create: { name: "Budget", tenantId: "attacker-tenant" },
      update: { name: "Updated", tenantId: "attacker-tenant" },
    },
    "current-tenant",
  );

  assert.deepEqual(args.where, { id: "record-id", tenantId: "current-tenant" });
  assert.deepEqual(args.create, { name: "Budget", tenantId: "current-tenant" });
  assert.deepEqual(args.update, { name: "Updated", tenantId: "current-tenant" });
});

test("overwrites tenant IDs in single and bulk creates", () => {
  const single = scopeTenantQuery(
    "Debt",
    "create",
    { data: { name: "Debt", tenantId: "attacker-tenant" } },
    "current-tenant",
  );
  const bulk = scopeTenantQuery(
    "Transaction",
    "createMany",
    { data: [{ name: "One" }, { name: "Two", tenantId: "attacker-tenant" }] },
    "current-tenant",
  );

  assert.deepEqual(single.data, { name: "Debt", tenantId: "current-tenant" });
  assert.deepEqual(bulk.data, [
    { name: "One", tenantId: "current-tenant" },
    { name: "Two", tenantId: "current-tenant" },
  ]);
});

test("fails closed for models without tenant ownership", () => {
  assert.throws(
    () => scopeTenantQuery("User", "findMany", {}, "current-tenant"),
    /cannot query model User/,
  );
});
