/** node tools/shoot.ts <out-dir> <seed> <cam> <t1,t2,...>: screenshots of the built page, opened from disk. */
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

interface Page {
  on(event: string, fn: (x: { text(): string; type(): string } & Error) => void): void;
  goto(url: string): Promise<unknown>;
  waitForFunction(fn: string, arg?: unknown, opts?: { timeout: number }): Promise<unknown>;
  waitForTimeout(ms: number): Promise<void>;
  screenshot(o: { path: string }): Promise<unknown>;
}
const { chromium } = createRequire(import.meta.url)('playwright') as {
  chromium: { launch(): Promise<{ newPage(o: object): Promise<Page>; close(): Promise<void> }> };
};
const [out = 'shots', seed = '5', cam = 'pack', times = '0'] = process.argv.slice(2);
const browser = await chromium.launch();
await Promise.all(
  times.split(',').map(async (t) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
    page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()));
    const at = t === 'start' ? '' : `&at=${t}`;
    await page.goto(`file://${resolve(import.meta.dirname, '../dist/index.html')}?seed=${seed}&cam=${cam}${at}`);
    await page.waitForFunction('window.marbleRun', undefined, { timeout: 90_000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}/${cam}-${t}.png` });
  }),
);
await browser.close();
