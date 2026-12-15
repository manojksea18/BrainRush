import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { startDb } from './helpers/db.js';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { redisConnection } from '../src/queues.js';

let stopDb, app;
beforeAll(async () => {
  stopDb = await startDb();
  await User.init(); // build unique indexes
  app = createApp();
});
afterAll(() => stopDb?.());
beforeEach(() => User.deleteMany({}));

const creds = { email: 'Ana@Example.com', username: 'ana_01', password: 'correct horse' };

describe('auth', () => {
  it('registers, sets an httpOnly cookie and hides the password hash', async () => {
    const res = await request(app).post('/api/auth/register').send(creds);
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: 'ana@example.com', username: 'ana_01', role: 'player' });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.headers['set-cookie'][0]).toMatch(/br_token=.+HttpOnly/);
    const stored = await User.findOne().select('+passwordHash');
    expect(stored.passwordHash).not.toContain('correct horse');
  });

  it('ignores a client-supplied role', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...creds, role: 'admin' });
    expect(res.body.user.role).toBe('player');
  });

  it('rejects invalid input and duplicates', async () => {
    expect((await request(app).post('/api/auth/register').send({ ...creds, password: 'short' })).status).toBe(400);
    await request(app).post('/api/auth/register').send(creds);
    expect((await request(app).post('/api/auth/register').send(creds)).status).toBe(409);
  });

  it('logs in, reads /me with the cookie, and logs out', async () => {
    await request(app).post('/api/auth/register').send(creds);
    const agent = request.agent(app);
    expect((await agent.post('/api/auth/login').send({ email: creds.email, password: 'wrong pass' })).status).toBe(401);
    expect((await agent.post('/api/auth/login').send({ email: creds.email, password: creds.password })).status).toBe(200);
    const me = await agent.get('/api/auth/me');
    expect(me.body.user.username).toBe('ana_01');
    await agent.post('/api/auth/logout');
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });

  it('rejects tampered tokens', async () => {
    const res = await request(app).get('/api/auth/me').set('Cookie', 'br_token=abc.def.ghi');
    expect(res.status).toBe(401);
  });
});

describe('authorization', () => {
  it('blocks non-admins from admin routes and allows admins', async () => {
    const agent = request.agent(app);
    expect((await agent.get('/api/admin/users')).status).toBe(401);
    await agent.post('/api/auth/register').send(creds);
    expect((await agent.get('/api/admin/users')).status).toBe(403);
    await User.updateOne({ username: 'ana_01' }, { role: 'admin' });
    const res = await agent.get('/api/admin/users?limit=5');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 1, page: 1, limit: 5 });
  });

  it('blocks disabled users', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(creds);
    await User.updateOne({}, { disabled: true });
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });
});

describe('redisConnection', () => {
  it('parses TLS URLs with credentials', () => {
    expect(redisConnection('rediss://default:p%40ss@host:6380')).toMatchObject({
      host: 'host', port: 6380, username: 'default', password: 'p@ss', tls: {}, maxRetriesPerRequest: null,
    });
  });
});
