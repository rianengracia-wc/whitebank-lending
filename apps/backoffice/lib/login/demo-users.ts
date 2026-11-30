export type DemoUser = { username: string; name: string; role: string };

// Synthetic demo users (seed data), in the order the sign-in dropdown lists them.
export const DEMO_USERS: DemoUser[] = [
  { username: 'paolo', name: 'Paolo Tan', role: 'Loan officer' },
  { username: 'rina', name: 'Rina Aquino', role: 'Approver' },
  { username: 'carlos', name: 'Carlos Mendoza', role: 'Approver, PHP 100,000 limit' },
  { username: 'marco', name: 'Marco Bautista', role: 'Loan operations' },
  { username: 'ella', name: 'Ella Reyes', role: 'Loan operations supervisor' },
  { username: 'diane', name: 'Diane Yu', role: 'Compliance' },
  { username: 'demo', name: 'Demo Operator', role: 'Demo operator' },
  { username: 'celia', name: 'Celia Ortiz', role: 'Credit risk manager' },
  { username: 'leo', name: 'Leo Santiago', role: 'Tenant administrator' },
  { username: 'jun', name: 'Jun Ramos', role: 'Collections' },
];

export const DEMO_PASSWORD = 'Demo#2026';

export function optionLabel(user: DemoUser): string {
  return `${user.role} · ${user.name}`;
}
