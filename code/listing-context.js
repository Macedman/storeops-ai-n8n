const p = $('New product in').item.json.body ?? {};
return { json: { product: p, prompt: `PRODUCT FACTS (use only these):\n${Object.entries(p).map(([k, v]) => `- ${k}: ${v}`).join('\n')}` } };
