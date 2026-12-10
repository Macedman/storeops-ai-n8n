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
const s = $('Stock: find low items').item.json;
const lines = s.items.map((i) => `- ${i.name} (SKU ${i.sku}): ${i.reorder_qty} units`).join('\n');
let email = String(ai.email_body || '');
// The quantities must come from our calculation. If the AI changed or dropped one, use the template.
const qtyOk = s.items.every((i) => email.includes(String(i.reorder_qty)));
if (!email || !qtyOk) email = `Hi ${s.supplier} team,\n\nWe'd like to place a reorder:\n${lines}\n\nCould you confirm availability and the delivery date?\n\nThank you,\nKapé & Co. Purchasing`;
const subject = clip(ai.subject || `Reorder request from Kapé & Co.`, 90);
const urgent = s.items.some((i) => i.days_left < i.lead_time_days);
const summary = s.items.map((i) => `${i.sku}: ${i.days_left}d left, order ${i.reorder_qty}`).join('; ');
return {
  json: {
    supplier: s.supplier, supplier_email: s.supplier_email, subject, email, urgent, items: s.items, ai_parsed: Object.keys(ai).length > 0,
    channel: urgent ? '#storeops-urgent' : '#storeops',
    log: { time: new Date().toISOString(), agent: 'stock-reorder', ref: s.supplier, decision: urgent ? 'stock-out before restock' : 'reorder soon', status: 'needs_approval', summary, ai_parsed: Object.keys(ai).length > 0 },
    slack_text: `${urgent ? '🚨' : '📦'} *Low stock* · ${s.supplier}\n${s.items.map((i) => `• ${i.name}: ${i.stock} left, sells ${i.avg_daily}/day → *${i.days_left} days* left (supplier lead time ${i.lead_time_days}d)${i.days_left < i.lead_time_days ? ' ⚠️ will sell out before restock' : ''}`).join('\n')}\n*Draft email to ${s.supplier_email} (approve before sending):*\n*Subject:* ${subject}\n>${email.replace(/\n/g, '\n>')}`,
  },
};
