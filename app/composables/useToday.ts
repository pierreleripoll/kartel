/** Today in Switzerland, as "2026-11-23". */
export function todayInSwitzerland(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' }).format(now)
}

/**
 * Today in Switzerland ("2026-11-23"), fixed at build time and sent to the
 * browser with the page. So the server HTML and the browser agree on which
 * dates are past. A site with an agenda is built again each night: turn on
 * the `schedule` block of .github/workflows/deploy.yml.
 */
export function useToday() {
  return useState('today', () => todayInSwitzerland())
}
