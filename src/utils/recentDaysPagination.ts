export interface RecentDaysSliceResult<T> {
  visibleItems: T[];
  visibleDatesCount: number;
  totalDatesCount: number;
  remainingItemsCount: number;
  remainingDatesCount: number;
}

/**
 * Slices a list of dated items to at most `maxDays` most recent distinct dates.
 */
export function sliceByRecentDays<T>(
  items: T[],
  getDateKey: (item: T) => string,
  maxDays: number
): RecentDaysSliceResult<T> {
  const distinctDatesDesc = Array.from(
    new Set(items.map((item) => getDateKey(item) || 'Khác'))
  ).sort((a, b) => {
    if (a === 'Khác') return 1;
    if (b === 'Khác') return -1;
    return b.localeCompare(a);
  });

  const allowedDates = new Set(distinctDatesDesc.slice(0, maxDays));
  const visibleItems = items.filter((item) => allowedDates.has(getDateKey(item) || 'Khác'));
  const remainingDatesCount = Math.max(0, distinctDatesDesc.length - allowedDates.size);
  const remainingItemsCount = Math.max(0, items.length - visibleItems.length);

  return {
    visibleItems,
    visibleDatesCount: allowedDates.size,
    totalDatesCount: distinctDatesDesc.length,
    remainingItemsCount,
    remainingDatesCount,
  };
}
