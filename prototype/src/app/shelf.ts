/** What the player has made, tracks or marbles, kept in this browser. Nothing is ever sent anywhere. */
export interface Kept {
  id: string;
  name: string;
  /** The track file, or the marble. */
  text: string;
}

type Store = Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>>;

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

/**
 * The storage is shared by every open tab, so it is read again before each look and each change. Only the one thing
 * being saved or deleted is ever changed.
 */
export class Shelf {
  /** False if this browser won't keep anything, so tracks last only until the page closes. */
  keeps = true;
  private readonly store: Store | null;
  private readonly key: string;
  private list: Kept[] = [];
  /** Saved here but not yet in the storage, because it was full or refused. */
  private readonly unsaved = new Set<string>();
  /** What the storage held, if it couldn't all be read. */
  private damaged: string | null = null;

  constructor(store: Store | null = browserStore(), what = 'tracks') {
    this.store = store;
    this.key = `marble-run ${what}`;
    try {
      store?.setItem(`${this.key} (test)`, '1');
      store?.removeItem?.(`${this.key} (test)`);
      this.keeps = store !== null;
    } catch {
      this.keeps = false;
    }
  }

  /** Newest first. */
  get tracks(): readonly Kept[] {
    this.read();
    return this.list;
  }

  get(id: string): Kept | undefined {
    return this.tracks.find((t) => t.id === id);
  }

  /** Saves a track, in place of the one with the same id. */
  put(track: Kept): void {
    this.read();
    this.list = [track, ...this.list.filter((t) => t.id !== track.id)];
    this.unsaved.add(track.id);
    this.write();
  }

  remove(id: string): void {
    this.read();
    this.list = this.list.filter((t) => t.id !== id);
    this.unsaved.delete(id);
    this.write();
  }

  /** "My track", then "My track 2", and so on. */
  freeName(base = 'My track'): string {
    const taken = new Set(this.tracks.map((t) => t.name));
    let name = base;
    for (let n = 2; taken.has(name); n++) name = `${base} ${n}`;
    return name;
  }

  private read(): void {
    let text: string | null = null;
    try {
      text = this.store?.getItem(this.key) ?? null;
    } catch { /* nothing to read, so what this page remembers stands */ }
    let raw: unknown = [];
    try {
      raw = JSON.parse(text ?? '[]');
    } catch { /* damaged, which the next lines notice */ }
    const stored = Array.isArray(raw) ? raw.filter(isKept) : [];
    const whole = text === null || (Array.isArray(raw) && raw.length === stored.length && (raw.length > 0 || text.trim() === '[]'));
    this.damaged = whole ? null : text;
    this.list = [...this.list.filter((t) => this.unsaved.has(t.id)), ...stored.filter((t) => !this.unsaved.has(t.id))];
  }

  private write(): void {
    try {
      // What can't be read is set aside before anything is saved over it.
      if (this.damaged !== null) this.store?.setItem(`${this.key} (damaged)`, this.damaged);
      this.store?.setItem(this.key, JSON.stringify(this.list));
      this.keeps = this.store !== null;
      if (this.keeps) this.unsaved.clear();
    } catch {
      this.keeps = false;
    }
  }
}
