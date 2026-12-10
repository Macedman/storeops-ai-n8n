// Read the JSON the AI returned. Never trust it blindly: on any problem, return {}.
function aiJson(j) {
  const c = j.content;
  const parts = Array.isArray(c) ? c : (c?.parts ?? []);
  const raw = parts.map((p) => p.text ?? "").join("") || j.text || j.output || "";
  try {
    const s = String(raw).replace(/```json|```/g, "");
    return JSON.parse(s.slice(s.indexOf("{"), s.lastIndexOf("}") + 1));
  } catch (e) {
    return {};
  }
}
const clip = (s, n) => (String(s ?? "").length > n ? String(s).slice(0, n - 1).trimEnd() + "…" : String(s ?? ""));

// The AI writes the script. Code checks length, claims and price before anyone films it.
const ai = aiJson($json);
const { request: r, product: p } = $('Content: build prompt').item.json;
const LIMIT = { tiktok: 60, reels: 90, shorts: 60 }[r.platform];
const BANNED = ['best', 'cure', 'guaranteed', '#1', 'miracle', 'healthiest', 'cheapest', 'boosts immunity'];
const issues = [];

const scenes = Array.isArray(ai.scenes) ? ai.scenes.slice(0, 8).map((s) => ({ shot: String(s.shot ?? ''), voiceover: String(s.voiceover ?? ''), on_screen_text: String(s.on_screen_text ?? '') })) : [];
const hook = String(ai.hook ?? '').trim();
const cta = String(ai.cta ?? '').trim();
const caption = String(ai.caption ?? '').trim();
let hashtags = Array.isArray(ai.hashtags) ? ai.hashtags.map((h) => '#' + String(h).replace(/^#/, '').replace(/\s+/g, '').toLowerCase()).filter((h) => h.length > 1) : [];

if (!p) issues.push(`no product with SKU ${r.sku}`);
if (!hook) issues.push('no hook');
if (scenes.length < 3) issues.push('fewer than 3 scenes');
if (!cta) issues.push('no call to action');

// Speaking time: about 2.5 words per second.
const spoken = [hook, ...scenes.map((s) => s.voiceover), cta].join(' ');
const words = spoken.split(/\s+/).filter(Boolean).length;
const seconds = Math.round(words / 2.5);
if (seconds > LIMIT) issues.push(`about ${seconds}s of voiceover, over the ${LIMIT}s limit for ${r.platform}`);
if (hook.split(/\s+/).length > 15) issues.push('hook is longer than 15 words (should grab attention in ~3s)');
const longText = scenes.filter((s) => s.on_screen_text.split(/\s+/).filter(Boolean).length > 8).length;
if (longText) issues.push(`${longText} on-screen text line(s) over 8 words`);
if (hashtags.length > 6) { issues.push(`hashtags cut from ${hashtags.length} to 6`); hashtags = hashtags.slice(0, 6); }

const allText = [hook, cta, caption, ...scenes.flatMap((s) => [s.voiceover, s.on_screen_text])].join(' ');
const found = BANNED.filter((w) => new RegExp(`(^|\\W)${w.replace('#', '\\#')}(\\W|$)`, 'i').test(allText));
if (found.length) issues.push(`banned claims: ${found.join(', ')}`);
// Any price in the script must be the real price.
const prices = [...allText.matchAll(/(?:\$|₱|PHP\s?)(\d+(?:\.\d+)?)/gi)].map((m) => Number(m[1]));
const wrong = p ? prices.filter((n) => n !== p.price) : [];
if (wrong.length) issues.push(`wrong price in script: ${wrong.map((n) => '$' + n).join(', ')} (real price $${p.price})`);

const ok = Object.keys(ai).length > 0;
const status = !ok ? 'needs_human' : issues.length ? 'needs_fixes' : 'ready_to_film';
const name = p?.name ?? r.sku;
return {
  json: {
    sku: r.sku, platform: r.platform, hook, scenes, cta, caption, hashtags, seconds, issues, status, ai_parsed: ok,
    channel: '#storeops',
    log: { time: new Date().toISOString(), agent: 'content-scripts', ref: `${r.sku} · ${r.platform}`, decision: clip(hook || '(no script)', 120), status, summary: issues.length ? issues.join('; ') : `~${seconds}s, all checks passed`, ai_parsed: ok },
    slack_text: ok
      ? `🎬 *Short-form script* · ${name} · ${r.platform} · ~${seconds}s · ${issues.length ? '⚠️ ' + issues.join('; ') : '✅ passed checks'}\n*Hook (0-3s):* ${hook}\n${scenes.map((s, i) => `*${i + 1}.* _${s.shot}_\n   🎙️ ${s.voiceover}${s.on_screen_text ? `\n   🔤 ${s.on_screen_text}` : ''}`).join('\n')}\n*CTA:* ${cta}\n*Caption:* ${caption} ${hashtags.join(' ')}`
      : `🎬 *Short-form script* · ${name} · ${r.platform}\n⚠️ AI unavailable, no script written. Try again later or write it manually.`,
  },
};
