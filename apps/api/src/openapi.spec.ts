import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule, configureApp } from './app.module';
import { buildOpenApi, routeList } from './openapi';
import request from 'supertest';
import { testAppOptions, UNREACHABLE_URL } from './test-utils';

/** Every route (the roles are enforced and tested per route in the AC-named suites). GET /tenant-config needs a sign-in like the rest: only health and sign-in are open (ADR-003 R1). */
const ROUTES = [
  'GET /health',
  // S5a
  'GET /applications/{id}/documents',
  'POST /applications/{id}/documents',
  'GET /applications/{id}/documents/{versionId}/content',
  'POST /applications/{id}/documents/{versionId}/review',
  'POST /auth/login',
  'GET /auth/me',
  'GET /applicants',
  'GET /products',
  'POST /applications',
  'GET /applications',
  'GET /applications/{id}',
  'GET /applications/{id}/history',
  'GET /applications/{id}/decision',
  'POST /applications/{id}/decision/replay',
  'POST /applications/{id}/accept-offer',
  'POST /applications/{id}/booking',
  'POST /applications/{id}/booking/approve',
  'GET /applications/{id}/loan',
  // S2
  'GET /queues/referral',
  'GET /queues/approval',
  'POST /applications/{id}/recommendation',
  'GET /applications/{id}/recommendation',
  'GET /override-reasons',
  'POST /applications/{id}/approval',
  'POST /applications/{id}/decline',
  'GET /tenant-config',
  'GET /holiday-calendar',
  // S3
  'GET /queues/booking-failed',
  'GET /queues/booking-reconciliation',
  'POST /applications/{id}/booking/retry',
  'GET /queues/compliance',
  'GET /applications/{id}/compliance',
  'GET /dev/simulators',
  'PUT /dev/simulators/{name}',
  // S8b
  'GET /dev/booked-loans',
  'POST /dev/booked-loans/{accountNumber}/missed-installments',
  // S10a
  'GET /reports/funnel',
  'GET /reports/turnaround',
  'GET /reports/decision-mix',
  // S10c
  'GET /reports/collections-performance',
  // S2b
  'POST /applications/{id}/withdraw',
  'POST /applications/{id}/cancel',
  // S10b
  'GET /applications/{id}/consents',
  'POST /applications/{id}/consents/{type}/grant',
  'POST /applications/{id}/consents/{type}/revoke',
  'GET /consent-records',
  // S9a
  'GET /rulesets',
  'GET /rulesets/change-log',
  'GET /rulesets/approvers',
  'GET /rulesets/{id}',
  'POST /rulesets',
  'PUT /rulesets/{id}',
  'POST /rulesets/{id}/submit',
  'POST /rulesets/{id}/approve',
  'POST /rulesets/{id}/reject',
  'POST /rulesets/{id}/rollback',
  'POST /rulesets/{id}/test-run',
  // S8a
  'POST /collections/feed/load',
  'GET /collections/overview',
  'GET /collections/queue',
  'GET /collections/cases/{id}',
  'POST /collections/cases/{id}/contacts',
];

const S3_ROUTES: [string, string][] = [
  ['get', '/queues/booking-failed'],
  ['get', '/queues/booking-reconciliation'],
  ['post', '/applications/1b000000-0000-4000-8000-000000000001/booking/retry'],
  ['get', '/queues/compliance'],
  ['get', '/applications/1b000000-0000-4000-8000-000000000001/compliance'],
  ['get', '/dev/simulators'],
  ['put', '/dev/simulators/bureau'],
  ['get', '/dev/booked-loans'],
  ['post', '/dev/booked-loans/SIM-0000000000/missed-installments'],
  ['get', '/reports/funnel'],
  ['get', '/reports/turnaround'],
  ['get', '/holiday-calendar'],
  ['get', '/reports/decision-mix'],
  ['get', '/reports/collections-performance'],
  ['post', '/applications/1b000000-0000-4000-8000-000000000001/withdraw'],
  ['post', '/applications/1b000000-0000-4000-8000-000000000001/cancel'],
  ['post', '/collections/feed/load'],
  ['get', '/collections/overview'],
  ['get', '/collections/queue'],
  ['get', '/collections/cases/1b000000-0000-4000-8000-000000000001'],
  ['post', '/collections/cases/1b000000-0000-4000-8000-000000000001/contacts'],
];

describe('OpenAPI document', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule.register(testAppOptions(UNREACHABLE_URL))] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });

  it('is built from the controllers and lists exactly the routes of every slice built so far, so no route is open by accident', () => {
    expect(routeList(buildOpenApi(app))).toEqual([...ROUTES].sort());
  });

  it.each(S3_ROUTES)('AC-S3-21 %s %s needs a token: 401 without one', async (method, path) => {
    const res = await (request(app.getHttpServer()) as unknown as Record<string, (p: string) => request.Test>)[method](path);
    expect(res.status).toBe(401);
  });
});

const S10B_ROUTES: [string, string][] = [
  ['get', '/applications/1b000000-0000-4000-8000-000000000001/consents'],
  ['post', '/applications/1b000000-0000-4000-8000-000000000001/consents/marketing/grant'],
  ['post', '/applications/1b000000-0000-4000-8000-000000000001/consents/credit_check/revoke'],
  ['get', '/consent-records'],
];

describe('OpenAPI document: consent routes', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule.register(testAppOptions(UNREACHABLE_URL))] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });

  it.each(S10B_ROUTES)('AC-S10B-27 %s %s needs a token: 401 without one', async (method, path) => {
    const res = await (request(app.getHttpServer()) as unknown as Record<string, (p: string) => request.Test>)[method](path);
    expect(res.status).toBe(401);
  });
});
