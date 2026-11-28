/** Today's calendar date in Asia/Manila (YYYY-MM-DD), used to compute the applicant's age for a Philippine bank. */
export function manilaDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}