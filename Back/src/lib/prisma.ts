import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { scopeTenantQuery } from "./tenantScope";

const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL
})

export const prisma = new PrismaClient({ adapter });

export const createTenantPrisma = (tenantId: string) => {
    return prisma.$extends({
        query: {
            $allModels: {
                async $allOperations({ model, operation, args, query }) {
                    if (!model) {
                        throw new Error("Tenant-scoped Prisma client cannot run model-less queries");
                    }

                    const scopedArgs = scopeTenantQuery(
                        model,
                        operation,
                        args as Record<string, unknown> & {
                            where?: Record<string, unknown>;
                            data?: Record<string, unknown> | Array<Record<string, unknown>>;
                            create?: Record<string, unknown>;
                            update?: Record<string, unknown>;
                        },
                        tenantId,
                    );

                    return query(scopedArgs as typeof args);
                },
            },
        },
    });
};
