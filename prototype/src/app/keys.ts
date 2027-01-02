/** Which key does what. */
export type Command = 'camera' | 'layout' | 'pause' | 'skip';

const KEYS: Record<string, Command> = { c: 'camera', v: 'layout', p: 'pause', escape: 'pause', ' ': 'skip' };

export const commandOf = (e: { key: string }): Command | null => KEYS[e.key.toLowerCase()] ?? null;
