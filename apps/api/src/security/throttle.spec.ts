import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthController, AuthService } from '@whitebank/base';
import request from 'supertest';

describe('rate limiting', () => {
  let app: INestApplication;
  const login = jest.fn(async () => ({ token: 't' }));

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot({ throttlers: [{ ttl: 60000, limit: 1000 }] })],
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: { login } }, { provide: APP_GUARD, useClass: ThrottlerGuard }],
    }).compile();
    app = mod.createNestApplication();
    await app.init();
  });
  afterAll(() => app.close());

  it('sign-in answers 429 after five attempts in a window, however generous the global limit', async () => {
    const send = () => request(app.getHttpServer()).post('/auth/login').send({ username: 'paolo', password: 'x' });
    for (let i = 0; i < 5; i++) expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(429);
  });
});
