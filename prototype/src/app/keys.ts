/** Which key does what. */
export type Command = { boost: [player: number, slot: number] } | 'camera' | 'layout' | 'skip';

/** Player 1, then player 2, each with two boosts. */
const BOOST_KEYS = [['1', '2'], ['9', '0']];

/** Goes by the key's place on the keyboard first: a French keyboard needs Shift to type a number. */
export function commandOf(e: { key: string; code: string }): Command | null {
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code)?.[1] ?? e.key;
  for (const [player, keys] of BOOST_KEYS.entries()) {
    const slot = keys.indexOf(digit);
    if (slot >= 0) return { boost: [player, slot] };
  }
  if (e.key === 'c' || e.key === 'C') return 'camera';
  if (e.key === 'v' || e.key === 'V') return 'layout';
  return e.key === 'Escape' ? 'skip' : null;
}
