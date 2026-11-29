export interface StoreHour { dayOfWeek: number; opensAt: string; closesAt: string }

/** Uses the merchandise subtotal before discounts for the free-delivery threshold. */
export function deliveryFeeFor(subtotal: number, fee: number, threshold: number | null): number {
  return threshold !== null && subtotal >= threshold ? 0 : fee;
}

/** Determines whether the current instant falls inside today's configured hours. */
export function isStoreOpen(hours: StoreHour[], timeZone: string, now: Date): boolean {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const part = (type: string) => parts.find(item => item.type === type)?.value;
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(part('weekday') ?? '');
  const time = `${part('hour')}:${part('minute')}`;
  return hours.some(hour => hour.dayOfWeek === day && time >= hour.opensAt && time < hour.closesAt);
}
