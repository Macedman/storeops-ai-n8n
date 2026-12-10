// All numbers are calculated here. The AI only writes the commentary.
const DAY = 86400000;
const now = Date.now();
const orders = $('Get orders (48h)').first().json.data ?? [];
const ads = $('Get ad spend').first().json.data ?? [];
function kpis(fromDays, toDays, adDay) {
  const os = orders.filter((o) => { const a = now - Date.parse(o.created_at); return a >= toDays * DAY && a < fromDays * DAY; });
  const revenue = os.reduce((s, o) => s + o.total, 0);
  const ad = ads.find((a) => a.days_ago === adDay) ?? { meta: 0, google: 0 };
  const spend = ad.meta + ad.google;
  const units = {};
  os.forEach((o) => o.items.forEach((i) => { units[i.name] = (units[i.name] ?? 0) + i.qty; }));
  const top = Object.entries(units).sort((a, b) => b[1] - a[1])[0];
  return { orders: os.length, revenue, aov: os.length ? Math.round((revenue / os.length) * 100) / 100 : 0, ad_spend: spend, roas: spend ? Math.round((revenue / spend) * 100) / 100 : null, top_product: top ? `${top[0]} (${top[1]} sold)` : '-' };
}
const today = kpis(1, 0, 1);
const prev = kpis(2, 1, 2);
const pct = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null);
const change = { revenue: pct(today.revenue, prev.revenue), orders: pct(today.orders, prev.orders), roas: today.roas && prev.roas ? pct(today.roas, prev.roas) : null };
return [{ json: { today, prev, change, prompt: `LAST 24H: ${JSON.stringify(today)}\nPREVIOUS 24H: ${JSON.stringify(prev)}\nCHANGE %: ${JSON.stringify(change)}\nBREAK-EVEN ROAS: 2.0` } }];
