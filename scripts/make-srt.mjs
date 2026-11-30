// Turns docs/video/captions.txt (`seconds | text` per line) into an .srt file, captions back to back.
// Usage: node scripts/make-srt.mjs [captions.txt] [out.srt]   -> docs/video/captions.srt by default
// Burn in:  ffmpeg -i demo.mp4 -vf "subtitles=captions.srt:force_style='FontSize=20,Outline=1'" demo-captioned.mp4
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const stamp = (seconds) => {
  const ms = Math.round(seconds * 1000);
  const p = (n, w) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000), 2)}:${p(Math.floor(ms / 60000) % 60, 2)}:${p(Math.floor(ms / 1000) % 60, 2)},${p(ms % 1000, 3)}`;
};

export function toSrt(text) {
  let t = 0;
  let n = 0;
  const blocks = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(\d+(?:\.\d+)?)\s*\|\s*(.*?)\s*$/.exec(line);
    if (!m || line.trimStart().startsWith('#')) continue;
    const seconds = Number(m[1]);
    const caption = m[2];
    if (seconds > 0 && caption) blocks.push(`${++n}\n${stamp(t)} --> ${stamp(t + seconds)}\n${caption}\n`);
    t += seconds;
  }
  return { srt: blocks.join('\n'), captions: n, totalSeconds: t };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [input = 'docs/video/captions.txt', output = 'docs/video/captions.srt'] = process.argv.slice(2);
  const { srt, captions, totalSeconds } = toSrt(readFileSync(input, 'utf8'));
  writeFileSync(output, srt);
  const min = Math.floor(totalSeconds / 60);
  console.log(`${captions} captions, ${min}:${String(Math.round(totalSeconds % 60)).padStart(2, '0')} in total -> ${output}${totalSeconds > 600 ? ' (over the 10-minute limit)' : ''}`);
}
