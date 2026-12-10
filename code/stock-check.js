// Days of stock left = stock ÷ average daily sales. Reorder when it won't last
// until a new delivery arrives (supplier lead time + 7-day safety buffer).
const BUFFER = 7, COVER_DAYS = 45;
const inv = $input.first().json.data ?? [];
const low = inv
  .map((p) => ({ ...p, days_left: p.avg_daily > 0 ? Math.round((p.stock / p.avg_daily) * 10) / 10 : 999 }))
  .filter((p) => p.days_left < p.lead_time_days + BUFFER)
  .map((p) => ({ ...p, reorder_qty: Math.max(10, Math.ceil(p.avg_daily * COVER_DAYS - p.stock)) }));
const bySupplier = {};
low.forEach((p) => { (bySupplier[p.supplier] ??= { supplier: p.supplier, supplier_email: p.supplier_email, items: [] }).items.push(p); });
return Object.values(bySupplier).map((s) => ({
  json: { ...s, prompt: `SUPPLIER: ${s.supplier}\nITEMS TO REORDER:\n${s.items.map((i) => `- ${i.name} (SKU ${i.sku}): ${i.reorder_qty} units`).join('\n')}\nREQUESTED DELIVERY: within ${Math.min(...s.items.map((i) => i.lead_time_days))} days` },
}));
