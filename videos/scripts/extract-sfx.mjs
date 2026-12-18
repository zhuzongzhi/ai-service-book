// 在无头浏览器中加载合成页面，读取 timeline.js 里用 sfx() 登记的音效时间轴 → output/.tmp/<项目>/sfx-cues.json
// 用法：node scripts/extract-sfx.mjs <项目目录，默认 video>
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const project = process.argv[2] || 'video';
const browser = await puppeteer.launch({
  executablePath: process.env.HYPERFRAMES_BROWSER_PATH,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--allow-file-access-from-files'],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(pathToFileURL(resolve(root, project, 'index.html')).href, { waitUntil: 'load' });
  await page.waitForFunction(() => Array.isArray(window.__SFX), { timeout: 10000 });
  if (errors.length) throw new Error('页面脚本报错：' + errors.join('; '));
  const data = await page.evaluate(() => ({ total: window.SCHEDULE.total, cues: window.__SFX }));
  const out = resolve(root, 'output/.tmp', project, 'sfx-cues.json');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(data, null, 1));
  console.log(`提取到 ${data.cues.length} 个音效，时长 ${data.total}s → ${out}`);
} finally {
  await browser.close();
}
