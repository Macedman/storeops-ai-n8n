// Pick the product and give the AI only its facts.
const req = $('Content request in').item.json.body ?? {};
const products = $json.data ?? [];
const product = products.find((p) => p.sku === req.sku) ?? null;
const platform = ['tiktok', 'reels', 'shorts'].includes(String(req.platform).toLowerCase()) ? String(req.platform).toLowerCase() : 'tiktok';
const angle = req.angle || 'show how the product is used in a morning coffee routine';
return {
  json: {
    request: { sku: req.sku ?? '', platform, angle },
    product,
    prompt: product
      ? `PLATFORM: ${platform}\nANGLE: ${angle}\nPRODUCT FACTS (use only these):\n- name: ${product.name}\n- price: $${product.price}\n- details: ${product.specs}`
      : `No product found for SKU ${req.sku}.`,
  },
};
