import { prisma } from '../../config/db.js';

export async function pingDatabase() {
    await prisma.$queryRaw`SELECT 1`;
}