// The order plus the catalog. The AI only turns the typed address into fields.
const req = $('Dropship order in').item.json.body ?? {};
const order = $('Dropship: get order').item.json.data ?? null;
const products = $json.data ?? [];
return {
  json: {
    order_number: String(req.order_number ?? '').replace('#', ''),
    order, products,
    prompt: `ADDRESS TYPED BY CUSTOMER: ${order?.shipping_address ?? '(none)'}`,
  },
};
