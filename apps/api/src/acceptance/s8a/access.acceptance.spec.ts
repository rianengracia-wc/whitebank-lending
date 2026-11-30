/**
 * S8a acceptance: only the Collections role works collections, and it is narrow. Covers AC-S8A-18 and 19, the sign-in of Jun,
 * and the demo-mode-off refusal of the feed switch (AC-S8A-27).
 */
import { Test } from '@nestjs/testing';
import { DEMO_PASSWORD } from '@whitebank/base';
import request from 'supertest';
import { AppModule, configureApp } from '../../app.module';
import { buildOpenApi, routeList } from '../../openapi';
import { testAppOptions } from '../../test-utils';
import { OTHER_USERS, PROBLEM, S8aCtx, boot8a, call, caseOf, count, itDb, loadFeed, resetCollections, shutdown } from './s8a-support';
import { dbUrl } from '../support';

describe('S8a acceptance: access control for collections', () => {
  let ctx: S8aCtx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot8a();
  });
  beforeEach(async () => {
    if (!ctx) return;
    await resetCollections(ctx);
    await loadFeed(ctx);
  });
  afterAll(() => shutdown(ctx as never));

  const COUNTS = ['collection_cases', 'collection_contacts', 'collection_promises', 'collection_case_history'];
  const snapshot = async () => Promise.all(COUNTS.map((t) => count(ctx, t)));

  const routes = (id: string): [string, string, Record<string, unknown>?][] => [
    ['post', '/collections/feed/load'],
    ['get', '/collections/overview'],
    ['get', '/collections/queue'],
    ['get', `/collections/cases/${id}`],
    ['post', `/collections/cases/${id}/contacts`, { channel: 'call', outcome: 'reached', note: 'x' }],
  ];

  for (const user of OTHER_USERS) {
    itDb(`AC-S8A-18 ${user} gets 403 on every collections route and nothing changes`, async () => {
      const id = (await caseOf(ctx, 'Teresa Villanueva')).id;
      const before = await snapshot();
      for (const [method, path, body] of routes(id)) {
        const res = await call(ctx, method as 'get' | 'post', path, ctx.tokens[user], body);
        expect([method, path, res.status]).toEqual([method, path, 403]);
        expect(res.headers['content-type']).toMatch(PROBLEM);
      }
      expect(await snapshot()).toEqual(before);
    });
  }

  itDb('AC-S8A-18 without a token every collections route is 401 and nothing changes', async () => {
    const id = (await caseOf(ctx, 'Teresa Villanueva')).id;
    const before = await snapshot();
    for (const [method, path, body] of routes(id)) {
      expect((await call(ctx, method as 'get' | 'post', path, undefined, body)).status).toBe(401);
    }
    expect(await snapshot()).toEqual(before);
  });

  itDb('AC-S8A-18 Jun signs in, reads her own profile, and works the collector queue', async () => {
    const login = await request(ctx.app.getHttpServer()).post('/auth/login').send({ username: 'jun', password: DEMO_PASSWORD });
    expect(login.status).toBe(200);
    expect(login.body.user ?? login.body).toMatchObject({ role: 'collections' });
    const me = await call(ctx, 'get', '/auth/me', ctx.tokens.jun);
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ username: 'jun', role: 'collections' });
    for (const [method, path, body] of routes((await caseOf(ctx, 'Teresa Villanueva')).id)) {
      const res = await call(ctx, method as 'get' | 'post', path, ctx.tokens.jun, body);
      expect([method, path, res.status < 300]).toEqual([method, path, true]);
    }
  });

  itDb('AC-S8A-19 every route not listed for the Collections role answers 403 (taken from the route list; sign-in, the profile and the branding and holiday calendar reads are open to any signed-in user)', async () => {
    const listed = routeList(buildOpenApi(ctx.app));
    const open = /^(GET \/health|POST \/auth\/login|GET \/auth\/me|GET \/tenant-config|GET \/holiday-calendar|[A-Z]+ \/collections\/)/;
    const others = listed.filter((r) => !open.test(r));
    expect(others.length).toBeGreaterThan(15);
    const uuid = '1b000000-0000-4000-8000-000000000001';
    for (const entry of others) {
      const [method, template] = entry.split(' ');
      const path = template.replace(/\{[^}]+\}/g, (m) => (m === '{name}' ? 'bureau' : uuid));
      const res = await call(ctx, method.toLowerCase() as 'get', path, ctx.tokens.jun, method === 'GET' ? undefined : {});
      expect([entry, res.status]).toEqual([entry, 403]);
    }
  });

  itDb('AC-S8A-19 the Collections user cannot list or open an application', async () => {
    expect((await call(ctx, 'get', '/applications', ctx.tokens.jun)).status).toBe(403);
    expect((await call(ctx, 'get', '/applications/1b000000-0000-4000-8000-000000000001', ctx.tokens.jun)).status).toBe(403);
  });

  itDb('AC-S8A-27 with demo mode off the demo operator cannot change the feed switch', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule.register({ ...testAppOptions(dbUrl as string), demoMode: false })] }).compile();
    const app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    try {
      for (let i = 0; i < 100 && (await request(app.getHttpServer()).get('/health')).status !== 200; i++) await new Promise((r) => setTimeout(r, 100));
      const login = await request(app.getHttpServer()).post('/auth/login').send({ username: 'demo', password: DEMO_PASSWORD });
      const res = await request(app.getHttpServer()).put('/dev/simulators/delinquency_feed').set('Authorization', `Bearer ${login.body.token}`).send({ mode: 'outage' });
      expect(res.status).toBe(403);
      expect(res.body.detail).toMatch(/Demo mode is off/);
    } finally {
      await app.close();
    }
  });
});

