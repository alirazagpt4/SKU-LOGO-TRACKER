import { prisma } from '../../config/db.js';

export async function findUserByEmail(email) {
  return prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      passwordHash: true,
      name: true,
      role: true,
      agencyId: true,
      active: true,
    },
  });
}

export async function findUserById(id) {
  return prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      agencyId: true,
      active: true,
      createdAt: true,
    },
  });
}
