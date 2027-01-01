/** When this copy of the game was built, so feedback from two versions never gets mixed up. Filled in by vite.config.ts. */
declare const __BUILD__: string | undefined;
export const BUILD = typeof __BUILD__ === 'string' ? __BUILD__ : 'not built';
