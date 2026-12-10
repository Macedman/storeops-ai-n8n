// Combine the ticket with the real order data and the product catalog, so the AI answers from facts.
const ticket = $('Ticket in').item.json.body ?? {};
const order = $('Support: get order').item.json.data ?? null;
const products = $json.data ?? [];
const orderText = order
  ? JSON.stringify({ number: order.number, status: order.status, created_at: order.created_at, delivered_at: order.delivered_at, items: order.items.map((i) => `${i.qty}x ${i.name}`), total: order.total, tracking: order.tracking })
  : 'No order found for this number.';
const catalog = products.map((p) => `- ${p.name} (${p.sku}, $${p.price}): ${p.specs ?? ''}`).join('\n');
return {
  json: {
    ticket: { name: ticket.name ?? '', email: ticket.email ?? '', order_number: ticket.order_number ?? '', message: ticket.message ?? '' },
    order,
    prompt: `TODAY: ${new Date().toISOString().slice(0, 10)}\nCUSTOMER: ${ticket.name ?? ''} <${ticket.email ?? ''}>\nMESSAGE: ${ticket.message ?? ''}\nORDER DATA: ${orderText}\nPRODUCT CATALOG:\n${catalog}`,
  },
};
