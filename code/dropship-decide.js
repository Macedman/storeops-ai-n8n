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

// The AI only splits the typed address into fields. Code checks every field against
// what the customer actually typed, routes each item to its supplier, checks supplier
// stock and margin, and writes the purchase orders and the customer message.
const ai = aiJson($json);
const { order_number, order: o, products } = $('Dropship: build context').item.json;
const bySku = Object.fromEntries(products.map((p) => [p.sku, p]));
const raw = String(o?.shipping_address ?? '');
const rawLow = raw.toLowerCase();
const rawDigits = raw.replace(/\D/g, '');
const issues = [];

// 1. Address: keep a field only if it really appears in what the customer typed.
const addr = {};
for (const f of ['name', 'street', 'barangay', 'city', 'province', 'postal_code', 'phone']) addr[f] = String(ai[f] ?? '').trim();
const digits = (s) => s.replace(/\D/g, '');
if (addr.postal_code && !rawDigits.includes(digits(addr.postal_code))) { issues.push(`postal code ${addr.postal_code} isn't in the customer's address (AI guessed it)`); addr.postal_code = ''; }
if (addr.phone && !rawDigits.includes(digits(addr.phone).slice(-10))) { issues.push(`phone ${addr.phone} isn't in the customer's address (AI guessed it)`); addr.phone = ''; }
for (const f of ['city', 'province']) {
  const word = addr[f].toLowerCase().replace(/\s+city$/, '').trim();
  if (addr[f] && !rawLow.includes(word)) { issues.push(`${f} "${addr[f]}" isn't in the customer's address (AI guessed it)`); addr[f] = ''; }
}
const ph = digits(addr.phone);
addr.phone = /^(0|63)9\d{9}$/.test(ph) ? '+63' + ph.slice(-10) : '';
if (!/^\d{4}$/.test(addr.postal_code)) addr.postal_code = '';
const missing = ['street', 'city', 'province', 'postal_code', 'phone'].filter((f) => !addr[f]);
if (missing.length) issues.push(`address missing: ${missing.join(', ').replace('_', ' ')}`);
const addressOk = !missing.length && Object.keys(ai).length > 0;

// 2. Route items: dropshipped items go to their supplier, the rest ship from our warehouse.
const MIN_MARGIN = 0.15;
const pos = {};
const warehouse = [];
for (const it of o?.items ?? []) {
  const p = bySku[it.sku];
  if (!p?.dropship) { warehouse.push(it); continue; }
  const margin = it.price - p.supplier_cost - p.ship_cost;
  const line = { sku: it.sku, name: it.name, qty: it.qty, unit_cost: p.supplier_cost, ship_cost: p.ship_cost, margin, margin_pct: Math.round((margin / it.price) * 100), in_stock: p.supplier_stock >= it.qty, supplier_stock: p.supplier_stock };
  if (!line.in_stock) issues.push(`${it.name}: supplier has ${p.supplier_stock}, order needs ${it.qty}`);
  if (margin <= 0) issues.push(`${it.name}: losing $${-margin} per unit (price $${it.price}, cost $${p.supplier_cost} + shipping $${p.ship_cost})`);
  else if (margin / it.price < MIN_MARGIN) issues.push(`${it.name}: margin only ${line.margin_pct}%`);
  (pos[p.supplier] ??= { supplier: p.supplier, supplier_email: p.supplier_email, ship_days: p.ship_days, lines: [] }).lines.push(line);
}
const orders = Object.values(pos).map((po) => ({ ...po, total_cost: po.lines.reduce((s, l) => s + l.qty * (l.unit_cost + l.ship_cost), 0) }));

// 3. Decision (rules, not AI).
let decision, status;
const outOfStock = orders.some((po) => po.lines.some((l) => !l.in_stock));
const losing = orders.some((po) => po.lines.some((l) => l.margin <= 0));
if (!o) { decision = 'order not found'; status = 'needs_human'; }
else if (!orders.length) { decision = 'no dropship items: ship from warehouse'; status = 'auto_done'; }
else if (outOfStock) { decision = 'hold: supplier out of stock'; status = 'needs_human'; }
else if (!addressOk) { decision = 'hold: confirm address with customer'; status = 'needs_human'; }
else if (losing) { decision = 'send POs, but price is below cost'; status = 'needs_approval'; }
else { decision = `send ${orders.length} PO(s) to supplier`; status = 'auto_approved'; }

const first = o?.customer?.name?.split(' ')[0] ?? 'there';
const customer_message = status === 'auto_approved' || status === 'needs_approval'
  ? `Hi ${first}, thanks for your order #${order_number}! ${orders.map((po) => `${po.lines.map((l) => l.name).join(', ')} ships from our fulfillment partner and arrives in ${po.ship_days} days`).join('; ')}${warehouse.length ? `; ${warehouse.map((w) => w.name).join(', ')} ships from our Manila warehouse` : ''}. We'll email tracking numbers as soon as they're available. Kapé & Co.`
  : outOfStock
    ? `Hi ${first}, thanks for your order #${order_number}. One item is temporarily out of stock with our supplier. We'll email you within 1 business day with a new date or a refund option. Kapé & Co.`
    : `Hi ${first}, thanks for your order #${order_number}! To make sure it reaches you, could you reply with your full address, including barangay, city, province, postal code and mobile number? Kapé & Co.`;

const icon = { auto_approved: '✅', auto_done: '✅', needs_approval: '🟡', needs_human: '🚨' }[status];
const ok = Object.keys(ai).length > 0;
const addrText = ['street', 'barangay', 'city', 'province', 'postal_code'].map((f) => addr[f]).filter(Boolean).join(', ');
return {
  json: {
    order_number, decision, status, address: addr, address_ok: addressOk, purchase_orders: orders, warehouse_items: warehouse, issues, customer_message, ai_parsed: ok,
    channel: status === 'needs_human' ? '#storeops-urgent' : '#storeops',
    log: { time: new Date().toISOString(), agent: 'dropship-orders', ref: '#' + order_number, decision, status, summary: clip(issues.length ? issues.join('; ') : `${orders.length} PO(s), address verified`, 200), ai_parsed: ok },
    slack_text: `${icon} *Dropship order* · #${order_number} · ${o ? o.customer.name + ' · $' + o.total : 'not found'}\n*Decision (rules):* ${decision} → *${status.replace('_', ' ')}*\n` +
      `*Address:* ${addressOk ? '✅' : '⚠️'} ${addrText || '(not usable)'}${addr.phone ? ' · ' + addr.phone : ''}\n   _typed:_ "${clip(raw, 140)}"\n` +
      orders.map((po) => `*PO → ${po.supplier}* (${po.supplier_email}) · cost $${po.total_cost} · ships in ${po.ship_days} days\n${po.lines.map((l) => `   ${l.in_stock ? '•' : '❌'} ${l.qty}× ${l.name} · margin ${l.margin < 0 ? "-$" + -l.margin : "$" + l.margin}/unit (${l.margin_pct}%)`).join('\n')}`).join('\n') +
      (warehouse.length ? `\n*From our warehouse:* ${warehouse.map((w) => `${w.qty}× ${w.name}`).join(', ')}` : '') +
      (issues.length ? `\n*Issues:*\n${issues.map((i) => '⚠️ ' + i).join('\n')}` : '') +
      `\n*Customer message:*\n>${customer_message}`,
  },
};
