import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule, configureApp } from './app.module';
import { buildOpenApi, routeList } from './openapi';
import { testAppOptions, UNREACHABLE_URL } from './test-utils';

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

  it('is built from the controllers and lists the routes that exist at this point', () => {
    expect(routeList(buildOpenApi(app))).toContain('GET /health');
  });
});