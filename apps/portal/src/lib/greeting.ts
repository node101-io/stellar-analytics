/** "Good morning." by local hour. */
export function greeting(date: Date = new Date()): string {
  const h = date.getHours()
  if (h < 5) return 'Good evening.'
  if (h < 12) return 'Good morning.'
  if (h < 18) return 'Good afternoon.'
  return 'Good evening.'
}
