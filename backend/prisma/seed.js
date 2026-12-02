import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { prisma } from '../src/config/db.js';

async function main() {
    const email = 'admin@skulogo.local';
    const passwordHash = await bcrypt.hash('Admin@12345', 10);

    const user = await prisma.user.upsert({
        where: { email },
        update: {
            active: true,
            role: 'admin',
        },
        create: {
            email,
            passwordHash,
            name: 'System Admin',
            role: 'admin',
            active: true,
        },
        select: {
            id: true,
            email: true,
            name: true,
            role: true,
            active: true,
        },
    });

    console.log('Seeded user:', user);
}

main()
    .catch((err) => {
        console.error('Seed failed:', err);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });