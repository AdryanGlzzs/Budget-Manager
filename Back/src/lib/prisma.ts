import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL
})

export const prisma = new PrismaClient({ adapter });

type PrismaScopedArgs = {
    where?: Record<string, unknown>;
    data?: Record<string, unknown> | Array<Record<string, unknown>>;
};

export const createTenantPrisma = (tenantId: string) => {
    return prisma.$extends({
        query: {
            $allModels: {
                async $allOperations({ model, operation, args, query }) {
                    
                    if (model as string === 'Tenant') {
                        return query(args);
                    }

                    const anyArgs = args as PrismaScopedArgs;

                    if (
                        ['findMany', 'findFirst', 'updateMany', 'deleteMany', 'count', 'aggregate'].includes(operation)
                    ) {
                        anyArgs.where = { ...anyArgs.where, tenantId };
                    }

                    if (operation === 'create') {
                        anyArgs.data = { ...anyArgs.data, tenantId };
                    }

                    if (operation === 'createMany' && Array.isArray(anyArgs.data)) {
                        anyArgs.data = anyArgs.data.map((item: any) => ({
                            ...item,
                            tenantId,
                        }));
                    }

                    return query(args);
                },
            },
        },
    });
};
