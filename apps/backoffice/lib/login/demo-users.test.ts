import { describe, expect, it } from 'vitest';
import { DEMO_PASSWORD, DEMO_USERS, optionLabel } from './demo-users';

const ORDER: [string, string][] = [
  ['paolo', 'Paolo Tan'],
  ['rina', 'Rina Aquino'],
  ['carlos', 'Carlos Mendoza'],
  ['marco', 'Marco Bautista'],
  ['ella', 'Ella Reyes'],
  ['diane', 'Diane Yu'],
  ['demo', 'Demo Operator'],
  ['celia', 'Celia Ortiz'],
  ['leo', 'Leo Santiago'],
  ['jun', 'Jun Ramos'],
];

const LABELS = [
  'Loan officer · Paolo Tan',
  'Approver · Rina Aquino',
  'Approver, PHP 100,000 limit · Carlos Mendoza',
  'Loan operations · Marco Bautista',
  'Loan operations supervisor · Ella Reyes',
  'Compliance · Diane Yu',
  'Demo operator · Demo Operator',
  'Credit risk manager · Celia Ortiz',
  'Tenant administrator · Leo Santiago',
  'Collections · Jun Ramos',
];

describe('demo users', () => {
  it('AC-LGN-02 lists the ten seeded users in the acceptance order', () => {
    expect(DEMO_USERS.map((u) => [u.username, u.name])).toEqual(ORDER);
  });

  it('AC-LGN-02 the second approver carries the PHP 100,000 limit in its role wording', () => {
    const carlos = DEMO_USERS.find((u) => u.username === 'carlos');
    expect(carlos?.role).toContain('PHP 100,000');
    expect(DEMO_USERS.filter((u) => u.role.includes('PHP 100,000'))).toHaveLength(1);
  });

  it('AC-LGN-03 usernames are unique, so each option identifies one account', () => {
    expect(new Set(DEMO_USERS.map((u) => u.username)).size).toBe(DEMO_USERS.length);
  });

  it('AC-LGN-02 an option reads "{role} · {name}"', () => {
    expect(DEMO_USERS.map(optionLabel)).toEqual(LABELS);
  });

  it('AC-LGN-05 the demo password is Demo#2026', () => {
    expect(DEMO_PASSWORD).toBe('Demo#2026');
  });
});
