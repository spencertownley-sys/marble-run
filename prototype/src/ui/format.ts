/** How times, places and gaps are written. */

export const clockText = (s: number): string => {
  // Rounded first, so 59.96 reads 1:00.0 and never 0:60.0.
  const tenths = Math.round(s * 10);
  return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`;
};

export const ordinal = (n: number): string => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;

/** Closer than the clock can show. */
export const isDeadHeat = (margin: number): boolean => margin < 0.0005;

/** The keys each player presses, by player and slot. `main.ts` listens for the same ones. */
export const KEYS = [['1', '2'], ['9', '0']] as const;
