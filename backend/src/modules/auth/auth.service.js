import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import * as repo from './auth.repository.js';

export async function login({ username, password }) {
  const normalizedUsername = username.trim().toLowerCase();
  const user = await repo.findUserByUsername(normalizedUsername);
  if (!user) {
    throw new AppError('Invalid username or password', 401, 'INVALID_CREDENTIALS');
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Invalid username or password', 401, 'INVALID_CREDENTIALS');
  }

  if (!user.active) {
    throw new AppError('Account is inactive', 403, 'ACCOUNT_INACTIVE');
  }

  const payload = {
    sub: user.id,
    role: user.role,
    agencyId: user.agencyId,
  };

  const accessToken = jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });

  return {
    accessToken,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      name: user.name,
      role: user.role,
      agencyId: user.agencyId,
    },
  };
}
