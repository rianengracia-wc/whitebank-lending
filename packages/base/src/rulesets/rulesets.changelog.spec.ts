import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('AC-S9A-09 the change log has no update or delete path in the module', () => {
  it('only inserts into and reads from ruleset_change_log', () => {
    const source = readFileSync(join(__dirname, 'rulesets.service.ts'), 'utf8');
    expect(source).not.toMatch(/UPDATE\s+ruleset_change_log|DELETE\s+FROM\s+ruleset_change_log|TRUNCATE/i);
    expect(source).not.toMatch(/(update|delete|remove|save)\(\s*RuleSetChangeLogEntity/);
    expect(source).toMatch(/insert\(RuleSetChangeLogEntity/);
  });

  it('never deletes a rule-set version', () => {
    const source = readFileSync(join(__dirname, 'rulesets.service.ts'), 'utf8');
    expect(source).not.toMatch(/DELETE\s+FROM\s+ruleset_versions|(delete|remove)\(\s*RuleSetVersionEntity/i);
  });
});
