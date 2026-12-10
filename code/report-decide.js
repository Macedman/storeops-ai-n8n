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

const ai = aiJson($json);
const { today: t, prev: p, change: c } = $('Report: calculate KPIs').item.json;
const fmt = (n) => (n === null ? 'n/a' : (n > 0 ? '+' : '') + n + '%');
const alert = t.roas !== null && t.roas < 2;
const bullets = Array.isArray(ai.bullets) && ai.bullets.length ? ai.bullets.slice(0, 3).map(String) : ['(AI summary unavailable: numbers above are still correct.)'];
const summary = clip(`Revenue $${t.revenue} (${fmt(c.revenue)}), ${t.orders} orders, ROAS ${t.roas ?? 'n/a'}`, 200);
return {
  json: {
    ...t, change: c, alert, bullets, ai_parsed: Object.keys(ai).length > 0,
    channel: alert ? '#storeops-urgent' : '#storeops',
    log: { time: new Date().toISOString(), agent: 'daily-report', ref: new Date().toISOString().slice(0, 10), decision: alert ? 'ROAS below break-even' : 'normal', status: 'auto_done', summary, ai_parsed: Object.keys(ai).length > 0 },
    slack_text: `📊 *Kapé & Co. daily report* (last 24h vs previous 24h)\n• Revenue: *$${t.revenue}* (${fmt(c.revenue)}) · Orders: *${t.orders}* (${fmt(c.orders)}) · AOV: $${t.aov}\n• Ad spend: $${t.ad_spend} · ROAS: *${t.roas ?? 'n/a'}* (${fmt(c.roas)})${alert ? ' ⚠️ below break-even 2.0' : ''}\n• Top product: ${t.top_product}\n*What it means:*\n${bullets.map((b) => '› ' + b).join('\n')}`,
  },
};
