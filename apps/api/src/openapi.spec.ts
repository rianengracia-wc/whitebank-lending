import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule, configureApp } from './app.module';
import { buildOpenApi, routeList } from './openapi';
import { testAppOptions, UNREACHABLE_URL } from './test-utils';

/** Every route (the roles are enforced and tested per route in the AC-named suites). GET /tenant-config needs a sign-in like the rest: only health and sign-in are open (ADR-003 R1). */
const ROUTES = [
  'GET /health',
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

  it('is built from the controllers and lists exactly the routes of S1 and S2, so no route is open by accident', () => {
    expect(routeList(buildOpenApi(app))).toEqual([...ROUTES].sort());
  });
});
