import { DataSource } from 'typeorm';
import { createDataSource } from '../data-source';
import { createApplicationInStatus, itWithDb, resetAndSeed } from './index';

describe('test fixtures for S3 statuses', () => {
  let ds: DataSource;

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ds = createDataSource(process.env.DATABASE_URL);
    await ds.initialize();
    await resetAndSeed(ds);
  });
  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
  });

  itWithDb('a Booking failed application has its failed booking request with the key and the approval', async () => {
    const id = await createApplicationInStatus(ds, { status: 'Booking failed', failedBooking: { key: 'k-1', attempts: 3 } });
    const [a] = await ds.query(`SELECT status, offered_amount FROM applications WHERE id = $1`, [id]);
    expect(a).toEqual({ status: 'Booking failed', offered_amount: '150000.00' });
    const [b] = await ds.query(`SELECT status, idempotency_key, attempts, approved_by IS NOT NULL AS approved FROM booking_requests WHERE application_id = $1`, [id]);
    expect(b).toEqual({ status: 'failed', idempotency_key: 'k-1', attempts: 3, approved: true });
  });

  itWithDb('an escalated Declined application has a KO_SANCTIONS record and its Compliance escalation', async () => {
    const id = await createApplicationInStatus(ds, { status: 'Declined', escalated: true });
    const [d] = await ds.query(`SELECT score, outcome, reason_codes FROM decision_records WHERE application_id = $1`, [id]);
    expect(d.score).toBeNull();
    expect(d.outcome).toBe('decline');
    expect(d.reason_codes[0].code).toBe('KO_SANCTIONS');
    const rows = await ds.query(`SELECT reason_code FROM compliance_escalations WHERE application_id = $1`, [id]);
    expect(rows).toEqual([{ reason_code: 'KO_SANCTIONS' }]);
  });
});
