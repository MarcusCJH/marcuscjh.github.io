/** Date formatting shared by the home page's blog band and the blog pages. */

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * Format `YYYY-MM-DD` as `21 May 2026`, or return it unchanged when it is
 * not a date.
 *
 * Done by hand rather than with `toLocaleDateString`, whose output depends on
 * the ICU data in whatever Node runs the build — the generated HTML has to be
 * identical on a laptop and in CI.
 */
export function formatPostDate(date: string): string {
  const [year, month, day] = date.split('-');
  const monthName = MONTHS[Number(month) - 1];
  if (!year || !monthName || !day) {
    return date;
  }
  return `${Number(day)} ${monthName} ${year}`;
}
