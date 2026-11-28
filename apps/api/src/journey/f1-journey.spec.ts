import { INestApplication } from '@nestjs/common';
import { SEED_IDS, createDataSource, testing } from '@whitebank/base';
import type { ApplicationDto, DecisionDto, HistoryEntryDto, LoanDto, ProductDto } from '@whitebank/core/shared';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { createTestApp, signIn } from '../test-utils';

const url = process.env.DATABASE_URL as string;
const itDb = testing.itWithDb;

/** The whole of flow F1 (task 7.2): Maria's application to a booked loan, through all four roles. */
describe('F1 journey: Maria Santos, PHP 150,000, auto-approved and booked', () => {
  let app: INestApplication;
  let ds: DataSource;

  beforeAll(async () => {
    if (!url) return;
    ds = createDataSource(url);
    await ds.initialize();
    await testing.resetAndSeed(ds);
    app = await createTestApp(url);
  });
  afterAll(async () => {
    await app?.close();
    if (ds?.isInitialized) await ds.destroy();
  });

  itDb('AC-F1-01 AC-F1-04 AC-F1-12 AC-F1-18 AC-F1-19 AC-F1-21 AC-F1-22 AC-F1-25 AC-F1-28 from application to Booked', async () => {
    const http = () => request(app.getHttpServer());
    const [paolo, rina, marco, ella] = await Promise.all([signIn(app, 'paolo'), signIn(app, 'rina'), signIn(app, 'marco'), signIn(app, 'ella')]);
    const as = (token: string) => ({ Authorization: `Bearer ${token}` });

    // Paolo picks Maria and the personal loan product, and submits with all three consents.
    const products = (await http().get('/products').set(as(paolo))).body as ProductDto[];
    const created = await http()
      .post('/applications')
      .set(as(paolo))
      .send({ applicantId: SEED_IDS.mariaApplicant, productId: products[0].id, amount: '150000.00', tenorMonths: 24, consents: ['credit_check', 'data_processing', 'terms'] });
    expect(created.status).toBe(201);
    const application = created.body as ApplicationDto;
    expect(application.status).toBe('Auto-approved'); // decided in the same request
    expect(application.amount).toBe('150000.00');
    const id = application.id;

    // The decision: score 742, grade A, auto-approve, simulated.
    const decision = (await http().get(`/applications/${id}/decision`).set(as(paolo))).body as DecisionDto;
    expect(decision).toMatchObject({ outcome: 'auto_approve', score: 742, grade: 'A', band: 'approve', simulated: true, ruleSetVersion: 'v2' });
    expect((await http().post(`/applications/${id}/decision/replay`).set(as(paolo))).body.matchesStored).toBe(true);

    // Loan ops cannot see the case until the offer is accepted; the approver cannot either (no recommendation, AC-F2-07).
    expect((await http().get(`/applications/${id}`).set(as(marco))).status).toBe(403);
    expect((await http().get(`/applications/${id}`).set(as(rina))).status).toBe(403);

    // Paolo marks the offer accepted (a simulated e-signature).
    const accepted = await http().post(`/applications/${id}/accept-offer`).set(as(paolo));
    expect([200, 201]).toContain(accepted.status);
    expect((await http().get(`/applications/${id}`).set(as(marco))).body.status).toBe('Offer accepted');

    // Marco prepares the booking; no loan exists yet, and Marco cannot approve his own.
    expect([200, 201]).toContain((await http().post(`/applications/${id}/booking`).set(as(marco))).status);
    expect((await http().get(`/applications/${id}/loan`).set(as(marco))).status).toBe(404);
    expect((await http().post(`/applications/${id}/booking/approve`).set(as(marco)).set('Idempotency-Key', 'journey-1')).status).toBe(403);

    // Ella (a different user, the supervisor) approves with a key; a repeat returns the same result.
    const approved = await http().post(`/applications/${id}/booking/approve`).set(as(ella)).set('Idempotency-Key', 'journey-1');
    expect([200, 201]).toContain(approved.status);
    const replay = await http().post(`/applications/${id}/booking/approve`).set(as(ella)).set('Idempotency-Key', 'journey-1');
    expect(replay.body).toEqual(approved.body);

    // The booked loan: exact schedule, simulated disbursement, records that agree.
    const loan = (await http().get(`/applications/${id}/loan`).set(as(ella))).body as LoanDto;
    expect(loan).toMatchObject({ principal: '150000.00', tenorMonths: 24, totalInterest: '19464.49', totalPaid: '169464.49', simulated: true });
    expect(loan.schedule).toHaveLength(24);
    expect(loan.schedule[0].instalment).toBe('7061.02');
    expect(loan.schedule[23]).toMatchObject({ instalment: '7061.03', balance: '0.00' });
    expect(loan.disbursement).toMatchObject({ amount: '150000.00', simulated: true });
    expect((await http().get(`/applications/${id}`).set(as(ella))).body.status).toBe('Booked');
    const counts = await ds.query(
      `SELECT (SELECT count(*)::int FROM sim_loan_accounts WHERE application_id = $1) AS accounts, (SELECT count(*)::int FROM sim_disbursements WHERE application_id = $1) AS disbursements`,
      [id],
    );
    expect(counts[0]).toEqual({ accounts: 1, disbursements: 1 });

    // The history lists every step in order with the right actors.
    const history = (await http().get(`/applications/${id}/history`).set(as(ella))).body as HistoryEntryDto[];
    expect(history.map((h) => h.toStatus)).toEqual(['Submitted', 'Auto-approved', 'Offer accepted', 'Pending booking approval', 'Booked']);
    expect(history.map((h) => h.actorType)).toEqual(['user', 'system', 'user', 'user', 'user']);
    expect([history[0], history[2], history[3], history[4]].map((h) => h.actorName)).toEqual(['Paolo Tan', 'Paolo Tan', 'Marco Bautista', 'Ella Reyes']);
    expect(history[1].simulated).toBe(true); // the automatic decision is labelled simulated
  });
});
