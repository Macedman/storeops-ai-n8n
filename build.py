import json, uuid, sys
CODE = lambda f: open(f'code/{f}').read()
GEM = {"googlePalmApi": {"id": "9mySOrvOd3u4IEmZ", "name": "Google Gemini(PaLM) Api account"}}
SLACK = {"slackApi": {"id": "H61QTRY53g8Yr5TG", "name": "Slack account"}}
SHEETS = {"googleSheetsOAuth2Api": {"id": "aWx9anodtEVTHvFL", "name": "Google Sheets account"}}
SHEET_ID = sys.argv[1] if len(sys.argv) > 1 else "PASTE_SHEET_ID"
BASE = "http://localhost:5678/webhook/storeops-store"
nodes, conns = [], {}
uid = lambda: str(uuid.uuid4())

def add(name, type_, ver, params, pos, **extra):
    n = {"parameters": params, "id": uid(), "name": name, "type": type_, "typeVersion": ver, "position": pos}
    n.update(extra); nodes.append(n); return name
def link(a, b, out=0):
    conns.setdefault(a, {"main": []})
    m = conns[a]["main"]
    while len(m) <= out: m.append([])
    m[out].append({"node": b, "type": "main", "index": 0})
def chain(*names):
    for a, b in zip(names, names[1:]): link(a, b)

def webhook(name, path, pos, method="POST", mode="onReceived"):
    p = {"httpMethod": method, "path": path, "options": {}}
    if mode != "onReceived": p["responseMode"] = mode
    return add(name, "n8n-nodes-base.webhook", 2.2, p, pos, webhookId=uid())
def code(name, f, pos, each=True):
    p = {"jsCode": CODE(f)}
    if each: p["mode"] = "runOnceForEachItem"
    return add(name, "n8n-nodes-base.code", 2, p, pos)
def get(name, query, pos):
    return add(name, "n8n-nodes-base.httpRequest", 4.2, {"url": f"={BASE}?{query}", "options": {}}, pos)
# Model routing: cheap Flash Lite for routine steps, stronger Flash models where writing quality matters.
# Free-tier quotas are per model, so Support and Dispute use different models to spread the 20 req/day limits.
LITE = ("models/gemini-3.5-flash-lite", "Gemini 3.5 Flash Lite")
FLASH = ("models/gemini-3.8-flash", "Gemini 3.8 Flash")
FLASH3 = ("models/gemini-3-flash-preview", "Gemini 3 Flash Preview")
def gemini(name, system, pos, model=LITE):
    return add(name, "@n8n/n8n-nodes-langchain.googleGemini", 1.2, {
        "modelId": {"__rl": True, "value": model[0], "mode": "list", "cachedResultName": model[1]},
        "messages": {"values": [{"content": "={{ $json.prompt }}"}]},
        "builtInTools": {}, "options": {"systemMessage": system}},
        pos, credentials=GEM, retryOnFail=True, waitBetweenTries=5000, onError="continueRegularOutput")
COLS = ["time", "agent", "ref", "decision", "status", "summary", "ai_parsed"]
def log(name, decide, pos):
    return add(name, "n8n-nodes-base.googleSheets", 4.7, {
        "operation": "append",
        "documentId": {"__rl": True, "value": SHEET_ID, "mode": "id"},
        "sheetName": {"__rl": True, "value": "gid=0", "mode": "list", "cachedResultName": "Activity"},
        "columns": {"mappingMode": "defineBelow",
            "value": {c: f"={{{{ $('{decide}').item.json.log.{c} }}}}" for c in COLS},
            "matchingColumns": [],
            "schema": [{"id": c, "displayName": c, "required": False, "defaultMatch": False, "display": True, "type": "string", "canBeUsedToMatch": True} for c in COLS],
            "attemptToConvertTypes": False, "convertFieldsToString": False},
        "options": {}}, pos, credentials=SHEETS, onError="continueRegularOutput")
def slack(name, decide, pos):
    return add(name, "n8n-nodes-base.slack", 2.7, {
        "select": "channel",
        "channelId": {"__rl": True, "value": f"={{{{ $('{decide}').item.json.channel }}}}", "mode": "name"},
        "text": f"={{{{ $('{decide}').item.json.slack_text }}}}",
        "otherOptions": {"includeLinkToWorkflow": False}}, pos, credentials=SLACK, webhookId=uid())
def note(text, pos, w, h, color=None):
    p = {"content": text, "height": h, "width": w}
    if color: p["color"] = color
    add(f"Note {len(nodes)}", "n8n-nodes-base.stickyNote", 1, p, pos)

X = lambda i: 220 * i + 340
ROW = 380
JSONRULE = " Reply with JSON only, no other text."
# ---- Header
note("# StoreOps AI: an AI back office for Kapé & Co.\n9 agents for a small Shopify coffee-gear store (6 operations + 3 growth: content, social, dropshipping). Each one: **trigger → store data → AI → rules → audit log (Google Sheets) → Slack**.\n\n**Design rules**\n- The AI reads, classifies and writes drafts. **Code makes every decision** that involves money, numbers or customer promises.\n- Every AI reply is validated; if the AI is down, each agent falls back to a safe default and still logs.\n- Anything risky is posted as a draft that needs a human's approval.\n- Store data comes from the **Mock Store API** lane. Point the HTTP nodes at the Shopify Admin API to go live.", [0, -420], 1150, 340)

# ---- Lane 0: Mock store API
y = 0
note("## 0 · Mock Store API\nGET `/webhook/storeops-store?resource=orders|order|products|inventory|ads`\nShopify-style demo data. Same day = same orders.", [0, y - 150], 900, 330, 7)
a = webhook("Store API (GET)", "storeops-store", [X(0), y], method="GET", mode="responseNode")
b = code("Mock store data", "mock-store.js", [X(1), y], each=False)
c = add("Return data", "n8n-nodes-base.respondToWebhook", 1.5, {"respondWith": "firstIncomingItem", "options": {}}, [X(2), y])
chain(a, b, c)

lanes = []
# ---- Lane 1: Support triage
y = ROW
note("## 1 · Support triage agent\nPOST `/webhook/storeops-ticket` `{name, email, order_number, message}`\nLooks up the order, classifies the ticket, drafts a reply from real order data. Refund/damage tickets are **handed to the Refund agent**.", [0, y - 150], 2050, 330, 5)
t = webhook("Ticket in", "storeops-ticket", [X(0), y])
g = get("Support: get order", "resource=order&number={{ encodeURIComponent($json.body.order_number ?? '') }}", [X(1), y])
gp = get("Support: get products", "resource=products", [X(2), y + 160])
ctx = code("Support: build context", "support-context.js", [X(2), y])
ai = gemini("Support: AI read + draft", "You are the support agent for Kapé & Co., a small online store selling coffee gear in the Philippines. Read the customer message and the ORDER DATA." + JSONRULE + ' {"category": "where_is_my_order" | "refund_request" | "damaged_item" | "product_question" | "other", "urgency": 1-5, "sentiment": "positive" | "neutral" | "negative" | "angry", "summary": "one sentence", "reply_draft": "friendly reply, max 90 words, signed Kapé & Co. Support"}. Only state facts found in ORDER DATA or PRODUCT CATALOG; for product questions, answer directly from the catalog. Never promise a refund, discount or date; say the team will review it.', [X(3), y], model=FLASH3)
d = code("Support: decide", "support-decide.js", [X(4), y])
lg = log("Support: log", d, [X(5), y]); sl = slack("Support: Slack", d, [X(6), y])
iff = add("Refund needed?", "n8n-nodes-base.if", 2.4, {"conditions": {"options": {"caseSensitive": True, "leftValue": "", "typeValidation": "strict", "version": 4},
    "conditions": [{"id": uid(), "leftValue": f"={{{{ $('{d}').item.json.handoff }}}}", "rightValue": True, "operator": {"type": "boolean", "operation": "true", "singleValue": True}}], "combinator": "and"}, "options": {}}, [X(7), y])
ho = add("Hand off to Refund agent", "n8n-nodes-base.httpRequest", 4.2, {"method": "POST", "url": "http://localhost:5678/webhook/storeops-refund",
    "sendBody": True, "specifyBody": "json",
    "jsonBody": f"={{{{ JSON.stringify({{ order_number: $('{d}').item.json.order_number, email: $('{d}').item.json.email, reason: $('{d}').item.json.message, source: 'support-triage' }}) }}}}", "options": {}}, [X(8), y - 90])
chain(t, g, gp, ctx, ai, d, lg, sl, iff); link(iff, ho, 0)

# ---- Lane 2: Refund handler
y = 2 * ROW
note("## 2 · Refund agent\nPOST `/webhook/storeops-refund` `{order_number, email, reason}`\nAI classifies the reason only. **Refund policy is code**: 30-day window, auto-approve damaged/wrong items up to $50, email must match, 'not received' + delivered = investigate. Replies are templates.", [0, y - 150], 1600, 330, 4)
t = webhook("Refund request in", "storeops-refund", [X(0), y])
g = get("Refund: get order", "resource=order&number={{ encodeURIComponent($json.body.order_number ?? '') }}", [X(1), y])
ctx = code("Refund: build context", "refund-context.js", [X(2), y])
ai = gemini("Refund: AI classify reason", "Classify why a customer of an online coffee-gear store wants a refund." + JSONRULE + ' {"reason": "damaged" | "wrong_item" | "not_received" | "changed_mind" | "other", "summary": "one short sentence"}', [X(3), y])
d = code("Refund: decide (policy)", "refund-decide.js", [X(4), y])
chain(t, g, ctx, ai, d, log("Refund: log", d, [X(5), y]), slack("Refund: Slack", d, [X(6), y]))

# ---- Lane 3: Dispute evidence builder
y = 3 * ROW
note("## 3 · Dispute agent\nPOST `/webhook/storeops-dispute` `{order_number, reason, amount, respond_by}`\nCollects tracking, delivery, signature and customer messages, **scores the evidence in code**, then the AI writes the rebuttal from that evidence only.", [0, y - 150], 1600, 330, 3)
t = webhook("Dispute in", "storeops-dispute", [X(0), y])
g = get("Dispute: get order", "resource=order&number={{ encodeURIComponent($json.body.order_number ?? '') }}", [X(1), y])
ctx = code("Dispute: collect evidence", "dispute-evidence.js", [X(2), y])
ai = gemini("Dispute: AI write rebuttal", "You write chargeback rebuttals for a small online store. Use ONLY the evidence given; never invent facts. Be factual and concise (max 150 words), cite dates, tracking and signature where present." + JSONRULE + ' {"rebuttal": "text", "summary": "one sentence"}', [X(3), y], model=FLASH)
d = code("Dispute: decide", "dispute-decide.js", [X(4), y])
chain(t, g, ctx, ai, d, log("Dispute: log", d, [X(5), y]), slack("Dispute: Slack", d, [X(6), y]))

# ---- Lane 4: Listing writer
y = 4 * ROW
note("## 4 · Product listing agent\nPOST `/webhook/storeops-product` `{sku, name, material, size, price, notes}`\nAI writes title, description, bullets, SEO and tags from the facts given. Code checks lengths and **banned claims** ('best', 'cure', 'guaranteed'…).", [0, y - 150], 1380, 330, 6)
t = webhook("New product in", "storeops-product", [X(0), y])
ctx = code("Listing: build prompt", "listing-context.js", [X(1), y])
ai = gemini("Listing: AI write copy", "You write Shopify product listings for Kapé & Co., a Filipino coffee-gear store. Warm, clear, no hype. Use only the PRODUCT FACTS. Do not use superlatives or health claims." + JSONRULE + ' {"title": "max 70 chars", "description": "60-120 words", "bullets": ["3-5 short benefit bullets"], "seo_meta": "max 155 chars", "tags": ["3-8 lowercase tags"]}', [X(2), y])
d = code("Listing: check copy", "listing-decide.js", [X(3), y])
chain(t, ctx, ai, d, log("Listing: log", d, [X(4), y]), slack("Listing: Slack", d, [X(5), y]))

# ---- Lane 5: Daily report
y = 5 * ROW
note("## 5 · Daily store report agent\nEvery day 8:00 (Manila) or POST `/webhook/storeops-report`\n**KPIs are calculated in code** (revenue, orders, AOV, ad spend, ROAS, top product). The AI only explains them. ROAS under 2.0 goes to #storeops-urgent.", [0, y - 150], 1600, 380, 2)
s = add("Every day 8:00", "n8n-nodes-base.scheduleTrigger", 1.2, {"rule": {"interval": [{"field": "cronExpression", "expression": "0 8 * * *"}]}}, [X(0), y])
w = webhook("Run report now", "storeops-report", [X(0), y + 160])
g1 = get("Get orders (48h)", "resource=orders&days=2", [X(1), y]); link(s, g1); link(w, g1)
g2 = get("Get ad spend", "resource=ads&days=2", [X(2), y])
k = code("Report: calculate KPIs", "report-kpis.js", [X(3), y], each=False)
ai = gemini("Report: AI explain numbers", "You are the analyst for a small online coffee-gear store. You get KPIs that are already calculated; never recalculate or invent numbers. Explain what matters in plain English for the owner." + JSONRULE + ' {"bullets": ["2-3 short bullets: what changed, likely why, one action"]}', [X(4), y])
d = code("Report: write summary", "report-decide.js", [X(5), y])
chain(g1, g2, k, ai, d, log("Report: log", d, [X(6), y]), slack("Report: Slack", d, [X(7), y]))

# ---- Lane 6: Low stock
y = 6 * ROW + 50
note("## 6 · Stock & reorder agent\nEvery day 9:00 (Manila) or POST `/webhook/storeops-stock`\nCode works out days of stock left (stock ÷ daily sales) vs supplier lead time + 7 days and the **reorder quantity** (45 days' cover). AI drafts one email per supplier; code checks the quantities weren't changed.", [0, y - 150], 1600, 380, 5)
s = add("Every day 9:00", "n8n-nodes-base.scheduleTrigger", 1.2, {"rule": {"interval": [{"field": "cronExpression", "expression": "0 9 * * *"}]}}, [X(0), y])
w = webhook("Run stock check now", "storeops-stock", [X(0), y + 160])
g = get("Stock: get inventory", "resource=inventory", [X(1), y]); link(s, g); link(w, g)
k = code("Stock: find low items", "stock-check.js", [X(2), y], each=False)
ai = gemini("Stock: AI draft supplier email", "You write short, polite purchase emails for Kapé & Co. to a supplier. Include every item and quantity exactly as given; do not change numbers." + JSONRULE + ' {"subject": "short subject", "email_body": "email text, max 120 words, signed Kapé & Co. Purchasing"}', [X(3), y])
d = code("Stock: check draft", "stock-decide.js", [X(4), y])
chain(g, k, ai, d, log("Stock: log", d, [X(5), y]), slack("Stock: Slack", d, [X(6), y]))

# ---- Lane 7: Short-form content scripts
y = 7 * ROW + 100
note("## 7 · Content script agent\nPOST `/webhook/storeops-content` `{sku, platform: tiktok|reels|shorts, angle}`\nAI writes a short-form video script (hook, shots, voiceover, on-screen text, CTA, caption) from the product facts. Code checks **speaking time vs the platform limit**, hook length, banned claims and that **every price is the real price**.", [0, y - 150], 1600, 330, 6)
t = webhook("Content request in", "storeops-content", [X(0), y])
g = get("Content: get products", "resource=products", [X(1), y])
ctx = code("Content: build prompt", "content-context.js", [X(2), y])
ai = gemini("Content: AI write script", "You write short-form video scripts (TikTok, Instagram Reels, YouTube Shorts) for Kapé & Co., a Filipino coffee-gear store. Casual, warm, Taglish is fine. Use only the PRODUCT FACTS; no superlatives or health claims. Open with a hook that works in the first 3 seconds. Keep it under 45 seconds of speech." + JSONRULE + ' {"hook": "max 12 words", "scenes": [{"shot": "what the camera shows", "voiceover": "what is said", "on_screen_text": "max 6 words"}], "cta": "one line", "caption": "max 150 chars", "hashtags": ["3-6 tags without #"]}', [X(3), y])
d = code("Content: check script", "content-decide.js", [X(4), y])
chain(t, g, ctx, ai, d, log("Content: log", d, [X(5), y]), slack("Content: Slack", d, [X(6), y]))

# ---- Lane 8: Multi-platform social posting
y = 8 * ROW + 100
note("## 8 · Social posting agent\nPOST `/webhook/storeops-social` `{message, sku?, platforms?, link?}`\nAI adapts one announcement for Facebook, Instagram, TikTok and X. Code enforces each platform's **character and hashtag limits**, handles links ('link in bio' where links don't work), checks claims and prices and **schedules each post** at that platform's best time. Posts wait for approval.", [0, y - 150], 1600, 330, 4)
t = webhook("Social post in", "storeops-social", [X(0), y])
g = get("Social: get products", "resource=products", [X(1), y])
ctx = code("Social: build prompt", "social-context.js", [X(2), y])
ai = gemini("Social: AI adapt per platform", "You write social media posts for Kapé & Co., a Filipino coffee-gear store. Adapt the ANNOUNCEMENT to each platform's style: Facebook friendly and informative, Instagram visual with emojis, TikTok short and playful, X punchy and under 230 characters. Use only the facts given; no superlatives or health claims. Put hashtags at the end of each post." + JSONRULE + ' {"posts": {"facebook": "text", "instagram": "text", "tiktok": "caption", "x": "text"}}', [X(3), y])
d = code("Social: check + schedule", "social-decide.js", [X(4), y])
chain(t, g, ctx, ai, d, log("Social: log", d, [X(5), y]), slack("Social: Slack", d, [X(6), y]))

# ---- Lane 9: Dropshipping orders
y = 9 * ROW + 100
note("## 9 · Dropshipping order agent\nPOST `/webhook/storeops-dropship` `{order_number}` (in production: Shopify *order paid* webhook)\nAI only splits the customer's typed address into fields; code **rejects any field that isn't in what the customer typed**. Code routes each item to its supplier, checks **supplier stock and margin**, writes the purchase orders and the customer message. Clean orders are auto-approved; problems go to #storeops-urgent.", [0, y - 150], 1820, 330, 3)
t = webhook("Dropship order in", "storeops-dropship", [X(0), y])
g = get("Dropship: get order", "resource=order&number={{ encodeURIComponent($json.body.order_number ?? '') }}", [X(1), y])
gp = get("Dropship: get products", "resource=products", [X(2), y])
ctx = code("Dropship: build context", "dropship-context.js", [X(3), y])
ai = gemini("Dropship: AI parse address", "You split a Philippine shipping address typed by a customer into fields. Copy values exactly as the customer wrote them. If a field is not in the text, leave it as an empty string; never guess or fill in a postal code, province or phone number." + JSONRULE + ' {"name": "", "street": "", "barangay": "", "city": "", "province": "", "postal_code": "", "phone": ""}', [X(4), y])
d = code("Dropship: route + check", "dropship-decide.js", [X(5), y])
chain(t, g, gp, ctx, ai, d, log("Dropship: log", d, [X(6), y]), slack("Dropship: Slack", d, [X(7), y]))

wf = {"name": "StoreOps AI (Kapé & Co.)", "nodes": nodes, "connections": conns, "active": False,
      "settings": {"executionOrder": "v1", "timezone": "Asia/Manila"}, "pinData": {}, "tags": []}
json.dump(wf, open("storeops-ai.json", "w"), ensure_ascii=False, indent=2)
print(len(nodes), "nodes;", sum(1 for n in nodes if n["type"].endswith("stickyNote")), "notes")
