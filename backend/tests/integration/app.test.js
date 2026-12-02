import request from 'supertest';
import { describe, it, expect } from 'vitest';
import app from '../../src/app.js';

describe('health', () => {
  it('GET /api/v1/health returns ok', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});

describe('error format', () => {
  it('unknown route returns 404 NOT_FOUND', async () => {
    const res = await request(app).get('/api/v1/xyz');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('malformed JSON returns 400 VALIDATION', async () => {
    const res = await request(app)
      .post('/api/v1/xyz')
      .set('Content-Type', 'application/json')
      .send('{bad json');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION');
  });
});
