// Renders the two submission documents in docs/submission to PDF with headless Chrome or Edge.
// Needs network (marked and mermaid load from cdnjs) and a Chrome or Edge install; CHROME_PATH overrides the lookup.
// Usage: node scripts/build-submission-pdf.mjs [file.md ...]   -> docs/submission/design-notes.pdf and ai-evidence.pdf by default
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// With no arguments: the two submission documents. With arguments: any markdown files, each rendered next to itself.
const FILES = process.argv.length > 2 ? process.argv.slice(2).map((f) => f.replace(/\.md$/, '')) : ['docs/submission/design-notes', 'docs/submission/ai-evidence'];
const CHROMES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

const chrome = CHROMES.find((p) => existsSync(p));
if (!chrome) throw new Error('No Chrome or Edge found; set CHROME_PATH');

const page = (md) => `<!doctype html><meta charset="utf-8"><title>doc</title>
<style>
  @page { size: A4; margin: 16mm 15mm; }
  body { font: 10.5pt/1.45 "Segoe UI", Arial, sans-serif; color: #111; }
  h1 { font-size: 18pt; margin: 0 0 8pt; } h2 { font-size: 13pt; margin: 14pt 0 4pt; } h3 { font-size: 11pt; margin: 10pt 0 3pt; }
  table { border-collapse: collapse; margin: 6pt 0; width: 100%; font-size: 9.5pt; } th, td { border: 1px solid #bbb; padding: 3pt 5pt; text-align: left; vertical-align: top; }
  code { font-size: 9pt; background: #f2f2f2; padding: 0 2pt; } pre { white-space: pre-wrap; }
  .mermaid { text-align: center; margin: 6pt 0; break-inside: avoid; } p, li { margin: 3pt 0; } table, pre { break-inside: avoid; }
</style>
<div id="out"></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/marked/12.0.2/marked.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/mermaid/10.9.1/mermaid.min.js"></script>
<script>
  const md = ${JSON.stringify(md).replace(/</g, '\\u003c')};
  const renderer = new marked.Renderer();
  renderer.code = (text, lang) => lang === 'mermaid' ? '<pre class="mermaid">' + text + '</pre>' : '<pre><code>' + text.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</code></pre>';
  document.getElementById('out').innerHTML = marked.parse(md, { renderer });
  mermaid.initialize({ startOnLoad: false, theme: 'neutral' });
  mermaid.run({ querySelector: '.mermaid' });
</script>`;

const dir = mkdtempSync(join(tmpdir(), 'wb-pdf-'));
for (const base of FILES) {
  const name = base.split('/').pop();
  const src = resolve(`${base}.md`);
  const html = join(dir, `${name}.html`);
  const pdf = resolve(`${base}.pdf`);
  writeFileSync(html, page(readFileSync(src, 'utf8')));
  execFileSync(chrome, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', '--virtual-time-budget=30000', `--print-to-pdf=${pdf}`, pathToFileURL(html).href], { stdio: 'ignore' });
  const pages = (readFileSync(pdf, 'latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  console.log(`${name}.pdf: ${pages} pages`);
}
