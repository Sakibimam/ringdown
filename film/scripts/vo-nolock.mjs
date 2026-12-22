#!/usr/bin/env node
// Narration generator for films: one clip per line through the locked voice on the mini (voiceb backend), each take read
// back by Whisper and strict-checked, paced to <= maxWps words per second with the clone's own speed setting (rubberband
// only for what the slowest setting leaves, tempo never below 0.88), trimmed, mastered with the approved chain, then
// assembled into narration.wav + timeline.json for Remotion. Re-runs skip lines whose text and take are unchanged.
//
//   node vo.mjs <lines.json> <outdir> [--only l01,l02] [--assemble-only]
//   node vo.mjs --audition "<one sentence>" <outdir> [voice ...]
//
// lines.json: { "voice": "heracles" | "<profile id>", "maxWps": 2.4, "gap": 0.3, "terms": [["g Trade", "\\bg[\\s-]*trade"]],
//               "lines": [{ "id": "l01", "text": "What Whisper must hear", "tts": "optional respelling sent to the voice", "pauseAfter": 0.6 }] }
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { strictMatch } from "./strict-check-local.mjs";

const here = "/Users/kamal/.agents/skills/narration-voice/scripts";
const MASTER = path.join(here, "master-voice.sh");
const ROSTER = JSON.parse(fs.readFileSync(path.join(here, "..", "voices.json"), "utf8")).voices;
const HOST = process.env.VOICE_HOST || "mini-ts";
const PAD = 0.06, FLOOR = 0.58, MIN_TEMPO = 0.88, TRIES = +(process.env.NV_TRIES || 12);

const sleep = (s) => spawnSync("sleep", [String(s)]);
const run = (cmd, args) => { const r = spawnSync(cmd, args, { encoding: "utf8" }); if (r.status !== 0) throw new Error(`${cmd} failed: ${r.stderr || r.error}`); return r.stdout; };
const probe = (f) => +run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).trim();
const words = (s) => s.split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)).length;
const ssh = (cmd) => spawnSync("ssh", ["-n", "-o", "ConnectTimeout=12", "-o", "BatchMode=yes", HOST, cmd], { encoding: "utf8", timeout: 420000 });
const profileOf = (v) => ROSTER[v]?.profile ?? (/^[0-9a-f]{8}$/.test(v) ? v : null);

function say(profile, text, speed, out) {
  const remote = `/tmp/nv-${process.pid}.wav`;
  const payload = JSON.stringify({ model: "tts-1", voice: profile, input: text, response_format: "wav", speed }).replace(/'/g, "'\\''");
  for (let i = 0; i < 4; i++) {
    const g = ssh(`curl -s -m 360 http://localhost:3900/v1/audio/speech -H 'content-type: application/json' -d '${payload}' -o ${remote} && test -s ${remote}`);
    if (g.status !== 0) { sleep(15); continue; }
    const t = ssh(`curl -s -m 180 http://localhost:3900/transcribe -F audio=@${remote}`);
    let heard;
    try { heard = JSON.parse(t.stdout).text ?? ""; } catch { sleep(15); continue; }
    const c = spawnSync("scp", ["-q", "-o", "ConnectTimeout=12", `${HOST}:${remote}`, out]);
    ssh(`rm -f ${remote}`);
    if (c.status === 0) return heard.trim();
  }
  throw new Error(`voice backend unreachable on ${HOST}: run "voiceb doctor", then "voiceb up"`);
}

const trim = (inp, out) => run("ffmpeg", ["-loglevel", "error", "-y", "-i", inp, "-af",
  `silenceremove=start_periods=1:start_threshold=-45dB:start_silence=${PAD},areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=${PAD},areverse`,
  "-ar", "48000", "-ac", "1", out]);

// clone speed setting for a wanted slow-down factor, measured 2026-10-03 on a 21 word phrase (speed 1.0 -> 5.76 s)
const CURVE = [[1, 1], [1.2, 0.8], [1.35, 0.7], [1.5, 0.65], [1.6, 0.6], [1.67, 0.55]];
function speedFor(f) {
  if (f <= 1) return 1;
  for (let i = 1; i < CURVE.length; i++) if (f <= CURVE[i][0]) {
    const [a, b] = [CURVE[i - 1], CURVE[i]];
    return Math.max(FLOOR, +(a[1] + ((f - a[0]) / (b[0] - a[0])) * (b[1] - a[1])).toFixed(2));
  }
  return FLOOR;
}

function take(profile, line, cfg, raw, out) {
  const n = words(line.text);
  let speed = 1, rec = null;
  for (let att = 1; att <= TRIES; att++) {
    const rawOut = path.join(raw, `${line.id}.raw.wav`), tr = path.join(raw, `${line.id}.trim.wav`);
    const heard = say(profile, line.tts ?? line.text, speed, rawOut);
    if (!strictMatch(line.text, heard, cfg.terms)) {
      console.log(line.id, "speed", speed, "REJECT heard:", JSON.stringify(heard));
      if (att % 2 === 0) speed = +Math.min(1, speed + 0.04).toFixed(2); // the slow clone drops words at some settings: vary the setting, not only the dice
      continue;
    }
    trim(rawOut, tr);
    const wps = n / probe(tr);
    console.log(line.id, "speed", speed, "wps", wps.toFixed(2), "ok");
    rec = { text: line.text, tts: line.tts ?? null, heard, speed, tries: att, stretch: 1, wps: +wps.toFixed(3) };
    if (wps <= cfg.maxWps) break;
    const next = Math.min(+(speed - 0.04).toFixed(2), speedFor(wps / (cfg.maxWps - 0.1)) * speed);
    if (speed > FLOOR) { speed = Math.max(FLOOR, +next.toFixed(2)); continue; }
    const ratio = Math.min(wps / (cfg.maxWps - 0.02), 1 / MIN_TEMPO);
    if (ratio > 1.005) {
      const st = path.join(raw, `${line.id}.stretch.wav`);
      run("rubberband", ["-3", "-t", ratio.toFixed(4), "-c", "5", tr, st]);
      fs.renameSync(st, tr);
      rec.stretch = +ratio.toFixed(3);
      rec.wps = +(n / probe(tr)).toFixed(3);
    }
    break;
  }
  if (!rec) return null;
  run("bash", [MASTER, path.join(raw, `${line.id}.trim.wav`), out]);
  rec.dur = +probe(out).toFixed(3);
  return rec;
}

function assemble(cfg, dir, results) {
  const clips = path.join(dir, "clips");
  const list = [], timeline = [];
  let t = 0;
  for (const [i, l] of cfg.lines.entries()) {
    const f = path.join(clips, `${l.id}.wav`);
    if (!results[l.id] || !fs.existsSync(f)) throw new Error(`no accepted take for ${l.id}; fix its wording and rerun`);
    const d = probe(f);
    timeline.push({ id: l.id, text: l.text, start: +t.toFixed(3), end: +(t + d).toFixed(3), wps: results[l.id].wps });
    list.push(`file '${f}'`);
    t += d;
    const gap = i === cfg.lines.length - 1 ? 0 : (l.pauseAfter ?? cfg.gap);
    if (gap > 0) {
      const g = path.join(clips, `gap-${Math.round(gap * 1000)}.wav`);
      if (!fs.existsSync(g)) run("ffmpeg", ["-loglevel", "error", "-y", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=mono", "-t", String(gap), "-c:a", "pcm_s16le", g]);
      list.push(`file '${g}'`);
      t += gap;
    }
  }
  const lst = path.join(dir, "concat.txt");
  fs.writeFileSync(lst, list.join("\n") + "\n");
  run("ffmpeg", ["-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", path.join(dir, "narration.wav")]);
  const total = probe(path.join(dir, "narration.wav"));
  fs.writeFileSync(path.join(dir, "timeline.json"), JSON.stringify({ duration: +total.toFixed(3), lines: timeline }, null, 1));
  const fast = timeline.filter((x) => x.wps > cfg.maxWps);
  console.log(`narration.wav ${total.toFixed(2)} s, ${timeline.length} lines, ${fast.length} over ${cfg.maxWps} wps${fast.length ? ": " + fast.map((x) => x.id).join(",") : ""}`);
  return fast.length;
}

function withLock(fn) { return fn(); }
function withLockOld(fn) {
  const lock = "/tmp/voiceb.lock"; // one generator at a time on the shared voice server
  while (true) { try { fs.mkdirSync(lock); break; } catch (e) { if (e.code !== "EEXIST") throw e; console.log("waiting for /tmp/voiceb.lock"); sleep(10); } }
  try { return fn(); } finally { fs.rmdirSync(lock); }
}

const argv = process.argv.slice(2);
if (argv[0] === "--audition") {
  const [, text, dir, ...names] = argv;
  if (!text || !dir) { console.error('usage: vo.mjs --audition "<sentence>" <outdir> [voice ...]'); process.exit(2); }
  fs.mkdirSync(dir, { recursive: true });
  const seen = new Set();
  withLock(() => {
    for (const v of names.length ? names : Object.keys(ROSTER)) {
      const p = profileOf(v);
      if (!p || seen.has(p)) continue;
      seen.add(p);
      const raw = path.join(dir, `${v}.raw.wav`), out = path.join(dir, `${v}.wav`);
      const heard = say(p, text, 1, raw);
      trim(raw, raw.replace(".raw", ".trim"));
      run("bash", [MASTER, raw.replace(".raw", ".trim"), out]);
      console.log(v.padEnd(10), p, strictMatch(text, heard) ? "ok    " : "REJECT", JSON.stringify(heard), out);
    }
  });
  process.exit(0);
}

const [linesFile, dirArg] = argv;
const dir = dirArg && path.resolve(dirArg);
if (!linesFile || !dirArg) { console.error("usage: vo.mjs <lines.json> <outdir> [--only id,id] [--assemble-only]"); process.exit(2); }
const cfg = { maxWps: 2.4, gap: 0.3, terms: [], ...JSON.parse(fs.readFileSync(linesFile, "utf8")) };
const profile = profileOf(cfg.voice ?? "");
if (!profile) { console.error(`unknown voice "${cfg.voice}". Use a key of voices.json (${Object.keys(ROSTER).join(", ")}) or an 8-hex profile id.`); process.exit(2); }
const ids = cfg.lines.map((l) => l.id);
if (new Set(ids).size !== ids.length) { console.error("duplicate line ids"); process.exit(2); }
const raw = path.join(dir, "raw"), clips = path.join(dir, "clips");
fs.mkdirSync(raw, { recursive: true });
fs.mkdirSync(clips, { recursive: true });
const resFile = path.join(dir, "results.json");
const results = fs.existsSync(resFile) ? JSON.parse(fs.readFileSync(resFile, "utf8")) : {};
const onlyIdx = argv.indexOf("--only");
const only = onlyIdx >= 0 ? argv[onlyIdx + 1].split(",") : null;

let failed = [];
if (!argv.includes("--assemble-only")) withLock(() => {
  for (const l of cfg.lines) {
    if (only && !only.includes(l.id)) continue;
    const out = path.join(clips, `${l.id}.wav`);
    const prev = results[l.id];
    if (!only && prev && prev.text === l.text && prev.tts === (l.tts ?? null) && prev.profile === profile && fs.existsSync(out)) continue;
    const rec = take(profile, l, cfg, raw, out);
    if (!rec) { delete results[l.id]; failed.push(l.id); console.log(l.id, `FAILED after ${TRIES} takes: reword it (shorter, no stacked trap words) or add a tts respelling`); }
    else results[l.id] = { ...rec, profile };
    fs.writeFileSync(resFile, JSON.stringify(results, null, 1));
  }
});
if (failed.length) { console.error(`lines with no accepted take: ${failed.join(", ")}`); process.exit(1); }
process.exit(assemble(cfg, dir, results) ? 3 : 0);
