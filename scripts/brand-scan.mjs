// Third-party brand scan for user-facing files. Node only, no dependencies.
// Usage: node scripts/brand-scan.mjs
// Exit 0 = clean, 1 = findings, 2 = no brand list configured (scan cannot run).
// Scope: public/**/*.{html,js,css,json}, desktop/** (.swift .plist .sh .md .html .js .css .json) and README.md, minus anything .gitignore excludes.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { relative, extname } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;

// Third-party brand names that product.md forbids on user-facing pages.
// Fill in from product.md. Tools we use (Cloudflare, jsDelivr, three.js, Blender, Kiro) and
// crypto words are deliberately NOT listed here.
// Names stored base64-encoded so the repo never contains them in plain text.
const BRANDS = ["R3Jvaw==","eEFJ","QmluYW5jZQ==","Qm90IFN0b3Jl","VHJhZGluZ1ZpZXc=","SHlwZXJsaXF1aWQ="].map((b) => Buffer.from(b, 'base64').toString());

if (BRANDS.length === 0) {
  console.error('brand-scan: BRANDS list is empty. Add the forbidden names before trusting this scan.');
  process.exitCode = 2;
} else {
  const PATTERN = new RegExp(`\\b(${BRANDS.join('|')})\\b`, 'gi');
  const SCAN_EXT = new Set(['.html', '.js', '.css', '.json']);
  const DESKTOP_EXT = new Set(['.swift', '.plist', '.sh', '.md', '.html', '.js', '.css', '.json']); // the macOS app (desktop/**)

  // git ls-files honours .gitignore (tracked and untracked-but-not-ignored files).
  const listed = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
    cwd: ROOT,
    encoding: 'utf8',
  }).split('\0').filter(Boolean);

  const files = listed.filter((f) =>
    (f.startsWith('public/') && SCAN_EXT.has(extname(f))) || (f.startsWith('desktop/') && DESKTOP_EXT.has(extname(f))) || f === 'README.md'
  );

  let hits = 0;
  for (const rel of files) {
    const lines = readFileSync(ROOT + rel, 'utf8').split('\n');
    lines.forEach((line, i) => {
      for (const m of line.matchAll(PATTERN)) {
        hits++;
        console.log(`${relative(ROOT, ROOT + rel)}:${i + 1}: "${m[0]}"  ${line.trim().slice(0, 120)}`);
      }
    });
  }
  console.log(hits ? `brand-scan: ${hits} finding(s)` : 'brand-scan: clean');
  process.exitCode = hits ? 1 : 0;
}
