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

// Check the AI's copy against store rules before anyone sees it.
const ai = aiJson($json);
const p = $('Listing: build prompt').item.json.product;
const BANNED = ['best', 'cure', 'guaranteed', '#1', 'miracle', 'healthiest', 'cheapest'];
const issues = [];

let title = String(ai.title || p.name || '').trim();
if (title.length > 70) { issues.push(`title cut from ${title.length} to 70 chars`); title = clip(title, 70); }
let meta = String(ai.seo_meta || '').trim();
if (!meta) issues.push('no SEO description');
if (meta.length > 160) { issues.push(`SEO description cut from ${meta.length} to 160 chars`); meta = clip(meta, 160); }
let bullets = Array.isArray(ai.bullets) ? ai.bullets.map(String).filter(Boolean).slice(0, 5) : [];
if (bullets.length < 3) issues.push('fewer than 3 bullets');
const description = String(ai.description || '').trim();
if (!description) issues.push('no description');
const tags = Array.isArray(ai.tags) ? ai.tags.map((t) => String(t).toLowerCase()).slice(0, 8) : [];

const allText = [title, meta, description, ...bullets].join(' ').toLowerCase();
const found = BANNED.filter((w) => new RegExp(`(^|\\W)${w.replace('#', '\\#')}(\\W|$)`).test(allText));
if (found.length) issues.push(`banned claims: ${found.join(', ')}`);
const status = issues.length ? 'needs_fixes' : 'ready_for_review';

return {
  json: {
    sku: p.sku, title, description, bullets, seo_meta: meta, tags, issues, status, ai_parsed: Object.keys(ai).length > 0,
    channel: '#storeops',
    log: { time: new Date().toISOString(), agent: 'listing-writer', ref: p.sku || p.name, decision: title, status, summary: issues.length ? issues.join('; ') : 'All checks passed', ai_parsed: Object.keys(ai).length > 0 },
    slack_text: `🛍️ *New listing draft* · ${p.sku} · ${status === 'ready_for_review' ? '✅ passed checks' : '⚠️ ' + issues.join('; ')}\n*Title:* ${title}\n*SEO:* ${meta}\n*Description:* ${clip(description, 600)}\n${bullets.map((b) => '• ' + b).join('\n')}\n*Tags:* ${tags.join(', ')}`,
  },
};
