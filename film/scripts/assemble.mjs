// frames.json + jpgs -> CFR mp4 (30 fps) holding each frame until the next one.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const [dir, out, fpsArg] = process.argv.slice(2); const fps = Number(fpsArg || 30);
const frames = JSON.parse(fs.readFileSync(dir + '/frames.json', 'utf8')).frames.filter((f) => fs.existsSync(dir + '/f' + String(f.i).padStart(6, '0') + '.jpg'));
const lines = [];
frames.forEach((f, i) => { const dur = i + 1 < frames.length ? frames[i + 1].t - f.t : 0.5; lines.push("file '" + dir + '/f' + String(f.i).padStart(6, '0') + ".jpg'", 'duration ' + Math.max(dur, 0.001).toFixed(4)); });
lines.push("file '" + dir + '/f' + String(frames.at(-1).i).padStart(6, '0') + ".jpg'");
fs.writeFileSync(dir + '/list.txt', lines.join('\n'));
execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', dir + '/list.txt', '-vf', 'fps=' + fps + ',scale=1920:1080:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-crf', '16', '-preset', 'fast', out]);
console.log(out, frames.length, 'frames', (frames.at(-1).t - frames[0].t).toFixed(2) + 's');
