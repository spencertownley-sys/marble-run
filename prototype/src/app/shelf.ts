/** The player's own tracks, kept in this browser. Nothing is ever sent anywhere. */
export interface Kept {
  id: string;
  name: string;
  /** The track file. */
  text: string;
}

const KEY = 'marble-run tracks';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Reading the storage at all can throw, for a page opened from disk or in a private window. */
const browserStore = (): Store | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};
const isKept = (v: unknown): v is Kept => {
  const k = v as Partial<Kept> | null;
  return typeof k === 'object' && k !== null && typeof k.id === 'string' && typeof k.name === 'string' && typeof k.text === 'string';
};

export class Shelf {
  /** Newest first. */
  tracks: Kept[] = [];
  /** False if this browser won't keep anything, so tracks last only until the page closes. */
  keeps = true;
  private readonly store: Store | null;

  constructor(store: Store | null = browserStore()) {
    this.store = store;
    try {
      const raw: unknown = JSON.parse(store?.getItem(KEY) ?? '[]');
      if (Array.isArray(raw)) this.tracks = raw.filter(isKept);
    } catch { /* an unreadable shelf is an empty one */ }
    this.write();
  }

  get(id: string): Kept | undefined {
    return this.tracks.find((t) => t.id === id);
  }

  /** Saves a track, in place of the one with the same id. */
  put(track: Kept): void {
    this.tracks = [track, ...this.tracks.filter((t) => t.id !== track.id)];
    this.write();
  }

  remove(id: string): void {
    this.tracks = this.tracks.filter((t) => t.id !== id);
    this.write();
  }

  /** "My track", then "My track 2", and so on. */
  freeName(base = 'My track'): string {
    const taken = new Set(this.tracks.map((t) => t.name));
    let name = base;
    for (let n = 2; taken.has(name); n++) name = `${base} ${n}`;
    return name;
  }

  private write(): void {
    try {
      this.store?.setItem(KEY, JSON.stringify(this.tracks));
      this.keeps = this.store !== null;
    } catch {
      this.keeps = false;
    }
  }
}
