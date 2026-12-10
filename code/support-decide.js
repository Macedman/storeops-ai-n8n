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
const ctx = $('Support: build context').item.json;
const t = ctx.ticket;

const categories = ['where_is_my_order', 'refund_request', 'damaged_item', 'product_question', 'other'];
const category = categories.includes(ai.category) ? ai.category : 'other';
let urgency = Math.round(Number(ai.urgency));
if (!(urgency >= 1 && urgency <= 5)) urgency = 3;
const sentiment = ['positive', 'neutral', 'negative', 'angry'].includes(ai.sentiment) ? ai.sentiment : 'neutral';

// Rules on top of the AI: angry customers and stuck parcels are always urgent.
const stuck = ctx.order?.status === 'in_transit' && Date.now() - Date.parse(ctx.order.created_at) > 7 * 86400000;
if (sentiment === 'angry' || stuck) urgency = Math.max(urgency, 4);

const handoff = category === 'refund_request' || category === 'damaged_item';
const reply = ai.reply_draft || `Hi ${t.name || 'there'}, thanks for reaching out. A member of our team will get back to you shortly. Kapé & Co. Support`;
const summary = clip(ai.summary || t.message || '(empty message)', 200);

return {
  json: {
    ...t, category, urgency, sentiment, summary, reply_draft: reply, handoff, ai_parsed: Object.keys(ai).length > 0,
    channel: urgency >= 4 ? '#storeops-urgent' : '#storeops',
    log: { time: new Date().toISOString(), agent: 'support-triage', ref: t.order_number ? '#' + String(t.order_number).replace('#', '') : t.email,
      decision: category, status: handoff ? 'handed_to_refunds' : 'reply_needs_approval', summary, ai_parsed: Object.keys(ai).length > 0 },
    slack_text: `${urgency >= 4 ? '🚨' : '💬'} *Support ticket* · ${category.replace(/_/g, ' ')} · urgency ${urgency}/5 · ${sentiment}\n*From:* ${t.name} (${t.email})${t.order_number ? ' · order #' + String(t.order_number).replace('#', '') : ''}\n*Summary:* ${summary}\n*Draft reply (approve before sending):*\n>${reply.replace(/\n/g, '\n>')}${handoff ? '\n➡️ Handed to the Refund agent.' : ''}`,
  },
};
