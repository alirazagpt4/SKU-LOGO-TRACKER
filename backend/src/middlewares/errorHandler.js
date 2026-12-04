import { ZodError } from 'zod';
import { logger } from '../config/logger.js';

export const errorHandler = (err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'VALIDATION', message: 'Invalid JSON body' } });
  }
  if (err.type === 'entity.too.large') {
    return res
      .status(413)
      .json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body too large' } });
  }
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: err.issues?.[0]?.message || 'Invalid request data',
      },
    });
  }

  const statusCode = err.statusCode || 500;
  if (statusCode === 500) logger.error({ err }, 'Unhandled error');

  res.status(statusCode).json({
    error: {
      code: err.code || 'INTERNAL_ERROR',
      message: statusCode === 500 ? 'Something went wrong' : err.message,
    },
  });
};