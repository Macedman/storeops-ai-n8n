// One message in, one draft per platform out. The AI only sees the message and the product facts.
const req = $('Social post in').item.json.body ?? {};
const products = $json.data ?? [];
const product = req.sku ? products.find((p) => p.sku === req.sku) ?? null : null;
const ALL = ['facebook', 'instagram', 'tiktok', 'x'];
const platforms = (Array.isArray(req.platforms) && req.platforms.length ? req.platforms : ALL).map((p) => String(p).toLowerCase()).filter((p) => ALL.includes(p));
return {
  json: {
    request: { message: req.message ?? '', sku: req.sku ?? '', link: req.link ?? 'https://kapeandco.example/shop', platforms },
    product,
    prompt: `PLATFORMS: ${platforms.join(', ')}\nANNOUNCEMENT: ${req.message ?? ''}\n${product ? `PRODUCT FACTS (use only these):\n- name: ${product.name}\n- price: $${product.price}\n- details: ${product.specs}` : 'No specific product.'}`,
  },
};
