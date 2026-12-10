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

// The AI only classifies the reason. The refund decision is made here, by fixed rules,
// and the customer reply is a template: the AI never decides money or writes a promise.
const ai = aiJson($json);
const { request: r, order: o } = $('Refund: build context').item.json;
const reasons = ['damaged', 'wrong_item', 'not_received', 'changed_mind', 'other'];
const reason = reasons.includes(ai.reason) ? ai.reason : 'other';

const POLICY = { windowDays: 30, autoApproveMax: 50 };
const DAY = 86400000;
const name = o?.customer?.name?.split(' ')[0] ?? 'there';
let decision, status, why;

if (!o) { decision = 'escalate'; status = 'needs_human'; why = 'Order not found.'; }
else if (r.email && r.email.toLowerCase() !== o.customer.email.toLowerCase()) { decision = 'escalate'; status = 'needs_human'; why = 'Email does not match the order.'; }
else if (o.delivered_at && Date.now() - Date.parse(o.delivered_at) > POLICY.windowDays * DAY) { decision = 'deny'; status = 'needs_approval'; why = `Delivered more than ${POLICY.windowDays} days ago.`; }
else if (reason === 'not_received' && o.status === 'delivered') { decision = 'investigate'; status = 'needs_approval'; why = 'Courier shows delivered: possible dispute risk.'; }
else if (reason === 'not_received') { decision = 'chase_courier'; status = 'auto_done'; why = 'Parcel still in transit: courier chased.'; }
else if ((reason === 'damaged' || reason === 'wrong_item') && o.total <= POLICY.autoApproveMax) { decision = 'refund'; status = 'auto_approved'; why = `${reason.replace('_', ' ')}, order total $${o.total} ≤ $${POLICY.autoApproveMax}.`; }
else { decision = 'refund'; status = 'needs_approval'; why = `${reason.replace('_', ' ')}, order total $${o?.total}: above auto-approve limit or unclear reason.`; }

const templates = {
  refund: `Hi ${name}, we're sorry about your order #${r.order_number}. We've ${status === 'auto_approved' ? 'issued' : 'started'} a refund of $${o?.total} to your original payment method; it usually shows within 5–7 business days. Kapé & Co. Support`,
  deny: `Hi ${name}, thanks for getting in touch about order #${r.order_number}. It was delivered more than ${POLICY.windowDays} days ago, which is outside our refund window, but we'd like to help: reply to this email and we'll look at a repair or replacement. Kapé & Co. Support`,
  investigate: `Hi ${name}, we're sorry the parcel for order #${r.order_number} hasn't reached you. Our courier marks it as delivered, so we've opened an investigation with them and will update you within 2 business days. Kapé & Co. Support`,
  chase_courier: `Hi ${name}, your order #${r.order_number} is still on its way. We've asked the courier for an update and will let you know as soon as we hear back. Kapé & Co. Support`,
  escalate: `Hi, thanks for your message. A member of our team will review your request and reply within 1 business day. Kapé & Co. Support`,
};
const icon = { auto_approved: '✅', auto_done: '✅', needs_approval: '🟡', needs_human: '🚨' }[status];
const summary = clip(ai.summary || r.reason, 200);

return {
  json: {
    order_number: r.order_number, reason, decision, status, why, amount: o?.total ?? null, reply_draft: templates[decision], ai_parsed: Object.keys(ai).length > 0,
    channel: status === 'needs_human' ? '#storeops-urgent' : '#storeops',
    log: { time: new Date().toISOString(), agent: 'refund-handler', ref: '#' + r.order_number, decision: `${decision} (${reason})`, status, summary: `${why} ${summary}`, ai_parsed: Object.keys(ai).length > 0 },
    slack_text: `${icon} *Refund request* · order #${r.order_number} · ${o ? '$' + o.total : 'no order'}${r.source !== 'direct' ? ' · via ' + r.source : ''}\n*Reason (AI):* ${reason.replace('_', ' ')} · *Decision (rules):* ${decision.replace('_', ' ')} → *${status.replace('_', ' ')}*\n*Why:* ${why}\n*Reply:*\n>${templates[decision]}`,
  },
};
