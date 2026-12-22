import { prisma } from '../../config/db.js';

export async function findUserByUsername(username) {
  return prisma.user.findUnique({
    where: { username },
    select: {
      id: true,
      username: true,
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
      username: true,
      email: true,
      name: true,
      role: true,
      agencyId: true,
      active: true,
      createdAt: true,
    },
  });
}
