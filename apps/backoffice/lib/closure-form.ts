/** The reason for withdrawing or cancelling, as a pure function: tested without rendering (LND-WF-012). */
export const REASON_MAX = 500;

/** The message under the field, or null when the reason is good to send. */
export function reasonError(reason: string): string | null {
  const text = reason.trim();
  if (!text) return 'Write the reason for closing this case';
  if (text.length > REASON_MAX) return `Keep it under ${REASON_MAX} characters`;
  return null;
}
