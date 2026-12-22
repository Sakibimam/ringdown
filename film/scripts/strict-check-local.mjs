// Strict read-back check: what the voice was asked to say and what Whisper heard must reduce to the same letters and the
// same numbers. Numbers are compared as values ("two thousand and fifty" == 2050), so Whisper writing digits is fine,
// but one inserted "a", "covered" for "cover", or a dropped number fails. A loose word-presence check lets all of those through.
// terms: [[spoken, regexSource], ...] for spelled names the voice must say whole, e.g. ["g Trade", "\\bg[\\s-]*trade"].
const NUM = new Set("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth twentieth".split(" "));
const key = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
export function canon(s, terms = []) {
  let t = s.toLowerCase().replace(/[$,]/g, " ").replace(/(\d)(st|nd|rd|th)\b/g, "$1");
  for (const [spoken, re] of terms) { t = t.replace(new RegExp(re, "gi"), key(spoken)); t = t.split(spoken.toLowerCase()).join(key(spoken)); }
  const w = t.replace(/[^a-z0-9' ]/g, " ").split(/\s+/).filter(Boolean).map((x) => x.replace(/'s$/, ""));
  const out = [];
  for (let i = 0; i < w.length; i++) {
    const x = w[i];
    if (/^\d/.test(x) || NUM.has(x) || x === "dollar" || x === "dollars" || x === "percent") continue;
    if (x === "and" && (NUM.has(w[i - 1]) || /^\d/.test(w[i - 1] ?? "")) && (NUM.has(w[i + 1]) || /^\d/.test(w[i + 1] ?? ""))) continue;
    out.push(x);
  }
  return out.join("");
}
const UNITS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, twentieth: 20 };
export function numbers(s) {
  const w = s.toLowerCase().replace(/\d+(?:\s*,\s*\d{3})+/g, (m) => m.replace(/[\s,]/g, "")).replace(/[$]/g, " ").replace(/\.(?=\s|$)/g, " ").replace(/(\d)(st|nd|rd|th)\b/g, "$1").replace(/[^a-z0-9 .-]/g, " ").split(/\s+/).filter(Boolean);
  const out = []; let cur = null, small = 0;
  const flush = () => { if (cur !== null) { out.push(cur + small); cur = null; small = 0; } };
  for (let i = 0; i < w.length; i++) {
    const x = w[i];
    if (/^\d+(\.\d+)?$/.test(x)) { flush(); let v = +x; if (w[i + 1] === "million") { v *= 1e6; i++; } else if (w[i + 1] === "thousand") { v *= 1e3; i++; } out.push(v); continue; }
    if (x in UNITS) { cur ??= 0; small += UNITS[x]; continue; }
    if (x === "hundred") { cur ??= 0; small = (small || 1) * 100; continue; }
    if (x === "thousand" || x === "million") { cur ??= 0; cur += (small || 1) * (x === "thousand" ? 1e3 : 1e6); small = 0; continue; }
    if (x === "and" && cur !== null && (w[i + 1] in UNITS)) continue;
    flush();
  }
  flush();
  return out;
}
const pre = (s, terms) => terms.reduce((x, [sp, re]) => x.replace(new RegExp(re, "gi"), key(sp)), s);
export const strictMatch = (asked, heard, terms = []) => canon(asked, terms) === canon(heard, terms) && JSON.stringify(numbers(pre(asked, terms))) === JSON.stringify(numbers(pre(heard, terms)));

if (process.argv[1]?.endsWith("strict-check.mjs") && process.argv[2] === "--selftest") {
  const T = [["g Trade", "\\bg[\\s-]*trade"]];
  const cases = [
    ["Stock markets close on Friday.", "Stock markets close on Friday.", true],
    ["It pays two thousand and fifty dollars.", "It pays $2,050.", true],
    ["The vault holds four hundred.", "The vault holds 400.", true],
    ["Open g Trade now.", "Open gTrade now.", true],
    ["We cover the gap.", "We covered the gap.", false],
    ["We cover the gap.", "We cover a gap.", false],
    ["It pays two thousand and fifty dollars.", "It pays $2,015.", false],
    ["Open g Trade now.", "Open GE trade now.", false],
    ["Aave lends it.", "Ava lends it.", false],
  ];
  let bad = 0;
  for (const [a, h, want] of cases) { const got = strictMatch(a, h, T); if (got !== want) bad++; console.log(got === want ? "ok  " : "FAIL", want ? "match " : "reject", JSON.stringify(a), "vs", JSON.stringify(h)); }
  process.exit(bad ? 1 : 0);
}
