import { describe, expect, it } from 'vitest';
import { MISSING_ROLE_MESSAGE, signInMessage } from './sign-in-message';

const WRONG = 'The sign-in details are not correct. Check them and try again.';
const WAIT = 'Too many sign-in attempts. Wait a minute and try again.';
const DOWN = 'Sign-in is not available right now. Try again.';

describe('signInMessage', () => {
  it.each([401, 422])('AC-LGN-06 %i gives the unchanged text and names neither field', (status) => {
    expect(signInMessage(status)).toBe(WRONG);
    expect(signInMessage(status)).not.toMatch(/password|user ?name/i);
  });

  it('AC-LGN-06 429 says to wait and names neither field', () => {
    expect(signInMessage(429)).toBe(WAIT);
    expect(signInMessage(429)).not.toMatch(/password|user ?name/i);
  });

  it.each([500, 502, 503, 400, 403, 404])('AC-LGN-06 status %i gives the not-available text', (status) => {
    expect(signInMessage(status)).toBe(DOWN);
  });

  it('AC-LGN-06 a network failure (null) gives the not-available text', () => {
    expect(signInMessage(null)).toBe(DOWN);
  });

  it('AC-LGN-04 the missing-role message is "Choose a role to sign in."', () => {
    expect(MISSING_ROLE_MESSAGE).toBe('Choose a role to sign in.');
  });
});
