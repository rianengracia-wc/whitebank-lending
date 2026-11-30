import { DataSource } from 'typeorm';
import { createDataSource } from '../data-source';
import { SEED_IDS, TENANT_ID } from '../seed-data';
import { itWithDb, resetAndSeed } from '../test-support';

/** AC-S9A-30 and AC-S9A-12: the database keeps the review state machine and the audit columns of a rule-set version. */
describe('ruleset_versions guard: status transitions and audit columns', () => {
  let ds: DataSource;

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ds = createDataSource(process.env.DATABASE_URL);
    await ds.initialize();
  });
  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
  });
  beforeEach(async () => {
    if (ds?.isInitialized) await resetAndSeed(ds);
  });

  /** Inserts a version of the given status; a published one needs and gets a unique future effective date. */
  async function insert(version: string, status: 'draft' | 'in_review' | 'published', day = 10): Promise<string> {
    const [row] = await ds.query(
      `INSERT INTO ruleset_versions (tenant_id, product_id, version, config, status, drafted_by, effective_from)
       VALUES ($1,$2,$3,'{"x":1}',$4,$5, CASE WHEN $4 = 'published' THEN now() + ($6 || ' days')::interval END) RETURNING id`,
      [TENANT_ID, SEED_IDS.product, version, status, SEED_IDS.celia, String(day)],
    );
    return row.id as string;
  }
  const setStatus = (id: string, status: string) => ds.query(`UPDATE ruleset_versions SET status = $2 WHERE id = $1`, [id, status]);
  const statusOf = async (id: string) => (await ds.query(`SELECT status FROM ruleset_versions WHERE id = $1`, [id]))[0].status as string;

  itWithDb('AC-S9A-30 a Published version cannot go back to Draft or In review, and its bands then stay locked', async () => {
    for (const back of ['draft', 'in_review']) {
      await expect(setStatus(SEED_IDS.ruleSetV2, back)).rejects.toThrow(/append-only|cannot/);
    }
    await expect(ds.query(`UPDATE ruleset_versions SET config = '{}' WHERE id = $1`, [SEED_IDS.ruleSetV2])).rejects.toThrow(/append-only/);
    expect(await statusOf(SEED_IDS.ruleSetV2)).toBe('published');
  });

  itWithDb('AC-S9A-30 a Draft cannot be set straight to Published', async () => {
    const id = await insert('v9', 'draft');
    await expect(ds.query(`UPDATE ruleset_versions SET status = 'published', effective_from = now() + interval '3 days' WHERE id = $1`, [id])).rejects.toThrow(/append-only|cannot/);
    expect(await statusOf(id)).toBe('draft');
  });

  itWithDb('AC-S9A-30 an Archived version cannot be set to any other status', async () => {
    for (const next of ['draft', 'in_review', 'published']) {
      await expect(setStatus(SEED_IDS.ruleSetV1, next)).rejects.toThrow(/append-only|cannot/);
    }
    expect(await statusOf(SEED_IDS.ruleSetV1)).toBe('archived');
  });

  itWithDb('AC-S9A-12 AC-S9A-30 the allowed steps are accepted: draft to in_review, back to draft, in_review to published, published to archived', async () => {
    const id = await insert('v9', 'draft');
    await setStatus(id, 'in_review');
    expect(await statusOf(id)).toBe('in_review');
    await setStatus(id, 'draft');
    expect(await statusOf(id)).toBe('draft');
    await setStatus(id, 'in_review');
    await ds.query(`UPDATE ruleset_versions SET status = 'published', effective_from = now() + interval '20 days', published_at = now() WHERE id = $1`, [id]);
    expect(await statusOf(id)).toBe('published');
    await setStatus(id, 'archived');
    expect(await statusOf(id)).toBe('archived');
    // A change that keeps the status is not a transition.
    await ds.query(`UPDATE ruleset_versions SET status = 'archived' WHERE id = $1`, [id]);
  });

  itWithDb('AC-S9A-30 who drafted, who approved and when it was published cannot be rewritten once set', async () => {
    const id = await insert('v9', 'in_review');
    // Unset values may be set once.
    await ds.query(
      `UPDATE ruleset_versions SET status = 'published', effective_from = now() + interval '30 days', published_at = now(), approved_by = $2 WHERE id = $1`,
      [id, SEED_IDS.leo],
    );
    const edits: [string, string, unknown][] = [
      ['drafted_by', 'drafted_by = $2', SEED_IDS.leo],
      ['approved_by', 'approved_by = $2', SEED_IDS.celia],
      ['published_at', 'published_at = $2', '2020-01-01T00:00:00Z'],
      ['approved_by cleared', 'approved_by = $2', null],
      ['published_at cleared', 'published_at = $2', null],
    ];
    for (const [label, set, value] of edits) {
      await expect(ds.query(`UPDATE ruleset_versions SET ${set} WHERE id = $1`, [id, value])).rejects.toThrow(/append-only|cannot/);
      expect(label).toBeTruthy();
    }
    const [row] = await ds.query(`SELECT drafted_by, approved_by FROM ruleset_versions WHERE id = $1`, [id]);
    expect(row).toEqual({ drafted_by: SEED_IDS.celia, approved_by: SEED_IDS.leo });
  });
});
