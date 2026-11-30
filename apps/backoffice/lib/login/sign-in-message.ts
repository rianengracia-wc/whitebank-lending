export const MISSING_ROLE_MESSAGE = 'Choose a role to sign in.';

/** What the sign-in screen says for a failed request: the status, or null when the request never got an answer. 401 and 422 share one text so it never says which input was wrong. */
export function signInMessage(status: number | null): string {
  if (status === 401 || status === 422) return 'The sign-in details are not correct. Check them and try again.';
  if (status === 429) return 'Too many sign-in attempts. Wait a minute and try again.';
  return 'Sign-in is not available right now. Try again.';
}
