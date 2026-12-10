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

// The AI adapts one message to each platform. Code enforces each platform's rules,
// handles links, picks the posting time and checks claims and prices.
const ai = aiJson($json);
const { request: r, product: p } = $('Social: build prompt').item.json;
const RULES = {
  facebook: { max: 500, tags: 3, link: 'inline' },
  instagram: { max: 2200, tags: 8, link: 'bio' },
  tiktok: { max: 2200, tags: 5, link: 'bio' },
  x: { max: 280, tags: 2, link: 'inline' },
};
// Best posting times (Manila) for a PH coffee audience; code picks the next one.
const SLOT = { facebook: 19, instagram: 20, tiktok: 21, x: 12 };
const BANNED = ['best', 'cure', 'guaranteed', '#1', 'miracle', 'healthiest', 'cheapest'];
const posts = ai.posts && typeof ai.posts === 'object' ? ai.posts : {};

function nextSlot(hour) {
  const manila = new Date(Date.now() + 8 * 3600000);
  const t = new Date(Date.UTC(manila.getUTCFullYear(), manila.getUTCMonth(), manila.getUTCDate(), hour - 8, 0));
  if (t.getTime() <= Date.now() + 30 * 60000) t.setUTCDate(t.getUTCDate() + 1);
  return new Date(t.getTime() + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ') + ' PHT';
}

const queue = r.platforms.map((platform) => {
  const rule = RULES[platform];
  const issues = [];
  let text = String(posts[platform] ?? '').trim();
  if (!text) { issues.push('AI gave no post, used the plain announcement'); text = r.message; }
  // Links: Instagram and TikTok captions can't link, so remove URLs and point to the bio.
  if (rule.link === 'bio') {
    if (/https?:\/\//.test(text)) { text = text.replace(/https?:\/\/\S+/g, '').replace(/\s{2,}/g, ' ').trim(); issues.push('link removed (not clickable here)'); }
    if (!/link in (our )?bio/i.test(text)) text += '\n\nLink in bio.';
  } else if (!text.includes(r.link)) {
    text += ' ' + r.link;
  }
  // Hashtag limit per platform.
  const tags = text.match(/#[\p{L}\p{N}_]+/gu) ?? [];
  if (tags.length > rule.tags) {
    tags.slice(rule.tags).forEach((t) => { text = text.replace(new RegExp(`\\s*${t}(?![\\p{L}\\p{N}_])`, 'u'), ''); });
    issues.push(`hashtags cut from ${tags.length} to ${rule.tags}`);
  }
  // X counts every link as 23 characters.
  const length = platform === 'x' ? text.replace(/https?:\/\/\S+/g, 'x'.repeat(23)).length : text.length;
  if (length > rule.max) issues.push(`${length} characters, over the ${rule.max} limit`);
  const found = BANNED.filter((w) => new RegExp(`(^|\\W)${w.replace('#', '\\#')}(\\W|$)`, 'i').test(text));
  if (found.length) issues.push(`banned claims: ${found.join(', ')}`);
  const prices = [...text.matchAll(/(?:\$|₱|PHP\s?)(\d+(?:\.\d+)?)/gi)].map((m) => Number(m[1]));
  if (p && prices.some((n) => n !== p.price)) issues.push(`wrong price (real price $${p.price})`);
  return { platform, text, length, max: rule.max, scheduled_for: nextSlot(SLOT[platform]), issues };
});

const ok = Object.keys(ai).length > 0;
const blocking = queue.filter((q) => q.issues.some((i) => /over the|banned|wrong price/.test(i)));
const status = !ok ? 'needs_human' : blocking.length ? 'needs_fixes' : 'needs_approval';
const icon = { facebook: '📘', instagram: '📸', tiktok: '🎵', x: '✖️' };
return {
  json: {
    message: r.message, sku: r.sku, queue, status, ai_parsed: ok,
    channel: '#storeops',
    log: { time: new Date().toISOString(), agent: 'social-posting', ref: r.sku || clip(r.message, 40), decision: `${queue.length} posts queued: ${queue.map((q) => q.platform).join(', ')}`, status, summary: queue.map((q) => `${q.platform}: ${q.issues.length ? q.issues.join(', ') : 'ok'}`).join('; '), ai_parsed: ok },
    slack_text: `📣 *Social posts* · ${clip(r.message, 80)} · ${status === 'needs_approval' ? '✅ ready, approve to publish' : '⚠️ ' + status.replace('_', ' ')}\n` +
      queue.map((q) => `${icon[q.platform]} *${q.platform}* · ${q.length}/${q.max} chars · ${q.scheduled_for}${q.issues.length ? ' · ⚠️ ' + q.issues.join('; ') : ''}\n>${q.text.replace(/\n/g, '\n>')}`).join('\n'),
  },
};
