import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import { describe, it, expect } from 'vitest';
import { validate } from '../../src/middlewares/validate.js';
import { errorHandler } from '../../src/middlewares/errorHandler.js';

const app = express();
app.use(express.json());
app.post(
  '/t/:id',
  validate({
    params: z.object({ id: z.string().uuid() }).strict(),
    body: z.object({ name: z.string().min(1) }).strict(),
  }),
  (req, res) => res.json({ data: req.validated }),
);
app.use(errorHandler);

const ID = '123e4567-e89b-12d3-a456-426614174000';

describe('validate middleware', () => {
  it('accepts valid input and exposes it on req.validated', async () => {
    const res = await request(app).post(`/t/${ID}`).send({ name: 'Loafer' });
    expect(res.status).toBe(200);
    expect(res.body.data.body.name).toBe('Loafer');
  });

  it('rejects a missing field with 400 VALIDATION', async () => {
    const res = await request(app).post(`/t/${ID}`).send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION');
  });

  it('rejects unknown fields', async () => {
    const res = await request(app).post(`/t/${ID}`).send({ name: 'x', extra: 1 });
    expect(res.status).toBe(400);
  });

  it('reports a bad URL parameter', async () => {
    const res = await request(app).post('/t/not-a-uuid').send({ name: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toContain('params.id');
  });
});
