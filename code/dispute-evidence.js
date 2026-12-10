// Collect the evidence from the order. Scoring is done here, not by the AI.
const d = $('Dispute in').item.json.body ?? {};
const o = $json.data ?? null;
const delivered = o?.status === 'delivered';
const evidence = [
  { item: 'Order found', ok: !!o },
  { item: 'Courier tracking number', ok: !!o?.tracking?.number, detail: o?.tracking ? `${o.tracking.carrier} ${o.tracking.number}` : '' },
  { item: 'Delivery confirmed by courier', ok: delivered, detail: o?.delivered_at ?? '' },
  { item: 'Signature on delivery', ok: !!o?.signature, detail: o?.signature ?? '' },
  { item: 'Customer contact after delivery', ok: (o?.messages ?? []).some((m) => m.from === 'customer' && o.delivered_at && Date.parse(m.at) > Date.parse(o.delivered_at)), detail: (o?.messages ?? []).filter((m) => m.from === 'customer').map((m) => `"${m.text}"`).join(' ') },
];
const weights = [0, 20, 35, 30, 15];
const score = evidence.reduce((s, e, i) => s + (e.ok ? weights[i] : 0), 0);
return {
  json: {
    dispute: { order_number: String(d.order_number ?? '').replace('#', ''), reason: d.reason ?? 'unknown', amount: d.amount ?? o?.total ?? null, respond_by: d.respond_by ?? '' },
    order: o, evidence, score,
    prompt: `DISPUTE REASON: ${d.reason}\nAMOUNT: $${d.amount ?? o?.total}\nORDER: ${o ? JSON.stringify({ number: o.number, customer: o.customer.name, created_at: o.created_at, items: o.items.map((i) => i.name), total: o.total }) : 'not found'}\nEVIDENCE:\n${evidence.map((e) => `- ${e.item}: ${e.ok ? 'YES' : 'NO'}${e.detail ? ' (' + e.detail + ')' : ''}`).join('\n')}\nTRACKING EVENTS: ${o ? o.tracking.events.map((e) => e.at.slice(0, 10) + ' ' + e.text).join('; ') : '-'}`,
  },
};
