const req = $('Refund request in').item.json.body ?? {};
const order = $json.data ?? null;
return {
  json: {
    request: { order_number: String(req.order_number ?? '').replace('#', ''), email: req.email ?? '', reason: req.reason ?? '', source: req.source ?? 'direct' },
    order,
    prompt: `CUSTOMER REASON: ${req.reason ?? ''}\nORDER STATUS: ${order ? order.status : 'not found'}\nITEMS: ${order ? order.items.map((i) => i.name).join(', ') : '-'}`,
  },
};
