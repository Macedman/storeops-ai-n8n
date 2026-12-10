// Mock Shopify-style store API for "Kapé & Co." (demo data, regenerated on every call).
// Every agent reads the store through this one endpoint, so going live means
// pointing the HTTP nodes at the Shopify Admin API instead.
const q = $input.first().json.query ?? {};
const DAY = 86400000;
const now = Date.now();
const today = Math.floor(now / DAY);
const ago = (ms) => new Date(now - ms).toISOString();

// Seeded random numbers: the same day always produces the same orders.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const products = [
  { sku: 'KC-PO-01', name: 'Pour-Over Dripper (Ceramic)', price: 28, stock: 6, supplier: 'Laguna Ceramics', supplier_email: 'orders@laguna-ceramics.example', lead_time_days: 14 },
  { sku: 'KC-KT-02', name: 'Gooseneck Kettle 1L', price: 49, stock: 40, supplier: 'Metro Steelworks', supplier_email: 'sales@metrosteel.example', lead_time_days: 21 },
  { sku: 'KC-GR-03', name: 'Hand Burr Grinder', price: 65, stock: 4, supplier: 'Metro Steelworks', supplier_email: 'sales@metrosteel.example', lead_time_days: 21 },
  { sku: 'KC-BN-04', name: 'Benguet Arabica Beans 500g', price: 22, stock: 120, supplier: 'Cordillera Growers Co-op', supplier_email: 'coop@cordillera-growers.example', lead_time_days: 10 },
  { sku: 'KC-BN-05', name: 'Batangas Barako Beans 500g', price: 19, stock: 15, supplier: 'Cordillera Growers Co-op', supplier_email: 'coop@cordillera-growers.example', lead_time_days: 10 },
  { sku: 'KC-FP-06', name: 'French Press 600ml', price: 32, stock: 55, supplier: 'Cebu Glassworks', supplier_email: 'hello@cebuglass.example', lead_time_days: 18 },
  { sku: 'KC-SC-07', name: 'Digital Coffee Scale', price: 26, stock: 9, supplier: 'Metro Steelworks', supplier_email: 'sales@metrosteel.example', lead_time_days: 21 },
  { sku: 'KC-FL-08', name: 'Paper Filters (100 pack)', price: 6, stock: 300, supplier: 'Laguna Ceramics', supplier_email: 'orders@laguna-ceramics.example', lead_time_days: 14 },
];
const bySku = Object.fromEntries(products.map((p) => [p.sku, p]));
const line = (sku, qty = 1) => ({ sku, name: bySku[sku].name, qty, price: bySku[sku].price });
const total = (items) => items.reduce((s, i) => s + i.qty * i.price, 0);

const customers = ['Paolo Garcia', 'Bea Mendoza', 'Carlo Villanueva', 'Nina Bautista', 'Rico Domingo', 'Joy Ramos', 'Ella Navarro', 'Migs Torres', 'Sam Aquino', 'Kat Flores'];
const weights = ['KC-BN-04', 'KC-BN-04', 'KC-BN-05', 'KC-BN-05', 'KC-BN-05', 'KC-FL-08', 'KC-FL-08', 'KC-PO-01', 'KC-PO-01', 'KC-GR-03', 'KC-KT-02', 'KC-FP-06', 'KC-SC-07', 'KC-SC-07'];

// Generated orders for the last 30 days
const orders = [];
let num = 2001;
for (let d = 30; d >= 1; d--) {
  const r = rng(today - d);
  const count = 3 + Math.floor(r() * 5);
  for (let k = 0; k < count; k++) {
    const items = [];
    const lines = 1 + Math.floor(r() * 3);
    for (let l = 0; l < lines; l++) {
      const sku = weights[Math.floor(r() * weights.length)];
      const found = items.find((i) => i.sku === sku);
      if (found) found.qty += 1; else items.push(line(sku));
    }
    const createdMs = (d - 1) * DAY + Math.floor(1 + r() * 22) * 3600000;
    const name = customers[Math.floor(r() * customers.length)];
    const delivered = d >= 5;
    orders.push({
      number: String(num++),
      customer: { name, email: name.toLowerCase().replace(/\s+/g, '.') + '@example.com' },
      created_at: ago(createdMs),
      items,
      total: total(items),
      status: delivered ? 'delivered' : 'in_transit',
      delivered_at: delivered ? ago(createdMs - 3 * DAY) : null,
      tracking: { carrier: 'LBC Express', number: 'LBC' + (900000 + num), events: [] },
      signature: null,
      messages: [],
    });
  }
}

// Hand-written demo orders, one per scenario the agents should handle
const demo = [
  { number: '1001', customer: { name: 'Maria Santos', email: 'maria.santos@example.com' }, age: 5, deliveredAgo: 2,
    items: [line('KC-PO-01'), line('KC-FL-08')], signature: null, messages: [] },
  { number: '1002', customer: { name: 'James Reyes', email: 'james.reyes@example.com' }, age: 9, deliveredAgo: null,
    items: [line('KC-KT-02')], signature: null, messages: [],
    events: [[9, 'Order picked up by courier, Manila hub'], [8, 'In transit to Cebu sorting facility'], [6, 'Held at sorting facility: address check']] },
  { number: '1003', customer: { name: 'Ana Cruz', email: 'ana.cruz@example.com' }, age: 48, deliveredAgo: 45,
    items: [line('KC-GR-03'), line('KC-BN-04')], signature: null, messages: [] },
  { number: '1004', customer: { name: 'Mark Lee', email: 'mark.lee@example.com' }, age: 15, deliveredAgo: 12,
    items: [line('KC-KT-02'), line('KC-SC-07')], signature: 'M. Lee',
    messages: [[11, 'customer', 'Got the kettle yesterday, looks great! Quick question: is the scale battery included?'], [11, 'store', 'Hi Mark, yes, 2 AAA batteries are in the box. Enjoy!']] },
  { number: '1005', customer: { name: 'Lisa Tan', email: 'lisa.tan@example.com' }, age: 8, deliveredAgo: 5,
    items: [line('KC-FP-06')], signature: null, messages: [] },
].map((o) => {
  const created = o.age * DAY;
  const events = o.events
    ? o.events.map(([d, text]) => ({ at: ago(d * DAY), text }))
    : [{ at: ago(created - 1 * DAY), text: 'Order picked up by courier, Manila hub' }, { at: ago(o.deliveredAgo * DAY), text: o.signature ? `Delivered, signed by ${o.signature}` : 'Delivered, left at front door' }];
  return {
    number: o.number,
    customer: o.customer,
    created_at: ago(created),
    items: o.items,
    total: total(o.items),
    status: o.deliveredAgo === null ? 'in_transit' : 'delivered',
    delivered_at: o.deliveredAgo === null ? null : ago(o.deliveredAgo * DAY),
    tracking: { carrier: 'LBC Express', number: 'LBC77' + o.number, events },
    signature: o.signature,
    messages: o.messages.map(([d, from, text]) => ({ at: ago(d * DAY), from, text })),
  };
});
const allOrders = [...demo, ...orders];

// Ad spend per day (index 1 = last 24 hours)
const ads = [];
for (let d = 1; d <= 30; d++) {
  const r = rng((today - d) * 7);
  ads.push({ days_ago: d, meta: Math.round(25 + r() * 30), google: Math.round(10 + r() * 20) });
}

let data = null;
const resource = String(q.resource || '');
if (resource === 'products') data = products;
else if (resource === 'order') {
  const n = String(q.number || '').replace(/[^0-9]/g, '');
  data = allOrders.find((o) => o.number === n) ?? null;
} else if (resource === 'orders') {
  const days = Number(q.days) || 30;
  data = allOrders.filter((o) => now - Date.parse(o.created_at) <= days * DAY);
} else if (resource === 'ads') {
  const days = Number(q.days) || 30;
  data = ads.filter((a) => a.days_ago <= days);
} else if (resource === 'inventory') {
  data = products.map((p) => {
    const sold = orders
      .filter((o) => now - Date.parse(o.created_at) <= 14 * DAY)
      .reduce((s, o) => s + o.items.filter((i) => i.sku === p.sku).reduce((a, i) => a + i.qty, 0), 0);
    return { ...p, sold_14d: sold, avg_daily: Math.round((sold / 14) * 100) / 100 };
  });
}

return [{ json: { ok: data !== null, resource, data } }];
