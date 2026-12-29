const TENANT_MODELS = new Set([
  "Transaction",
  "RecurringTransaction",
  "Budget",
  "SavingGoal",
  "Debt",
]);

const WHERE_OPERATIONS = new Set([
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "findUnique",
  "findUniqueOrThrow",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "delete",
  "deleteMany",
  "count",
  "aggregate",
  "groupBy",
]);

type QueryArgs = Record<string, unknown> & {
  where?: Record<string, unknown>;
  data?: Record<string, unknown> | Array<Record<string, unknown>>;
  create?: Record<string, unknown>;
  update?: Record<string, unknown>;
};

function addTenantToData(
  data: Record<string, unknown> | Array<Record<string, unknown>> | undefined,
  tenantId: string,
) {
  if (Array.isArray(data)) {
    return data.map((item) => ({ ...item, tenantId }));
  }
  return data ? { ...data, tenantId } : data;
}

export function scopeTenantQuery(
  model: string,
  operation: string,
  args: QueryArgs,
  tenantId: string,
): QueryArgs {
  if (!TENANT_MODELS.has(model)) {
    throw new Error(`Tenant-scoped Prisma client cannot query model ${model}`);
  }

  const scopedArgs: QueryArgs = { ...args };

  if (WHERE_OPERATIONS.has(operation)) {
    scopedArgs.where = { ...args.where, tenantId };
  }

  if (operation === "create" || operation === "createMany" || operation === "createManyAndReturn") {
    scopedArgs.data = addTenantToData(args.data, tenantId);
  }

  if (operation === "upsert") {
    scopedArgs.where = { ...args.where, tenantId };
    scopedArgs.create = { ...args.create, tenantId };
    scopedArgs.update = { ...args.update, tenantId };
  }

  return scopedArgs;
}
