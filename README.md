# StoreOps AI: an AI back office for a small online store (n8n + Gemini + Google Sheets + Slack)

Nine n8n agents that run the daily work of **Kapé & Co.**, a demo Shopify store selling coffee gear in the Philippines:

- **Operations:** support tickets, refunds, payment disputes, product listings, a daily sales report and stock reorders.
- **Growth:** short-form video scripts, multi-platform social posts and dropshipping order fulfillment.

Each agent follows the same pattern:

**trigger → fetch store data → AI reads / drafts → code applies the rules → audit log (Google Sheets) → Slack**

The main design rule: **the AI reads, classifies and drafts text. Code makes every decision that involves money, numbers or a promise to a customer**, and anything risky is posted to Slack as a draft for a person to approve.

## The agents

| # | Agent | Trigger | What the AI does | What code decides |
|---|---|---|---|---|
| 1 | **Support triage** | `POST /webhook/storeops-ticket` | Classifies the ticket, scores urgency and sentiment, drafts a reply from the real order data and the product catalog | Validates the AI output; angry customers and parcels stuck over 7 days are always urgent; refund and damage tickets are **handed to the Refund agent** |
| 2 | **Refund** | `POST /webhook/storeops-refund` (or hand-off from Support) | Classifies the reason only (damaged, wrong item, not received, changed mind) | The whole refund policy: 30-day window, auto-approve damaged or wrong items up to $50, email must match the order, "not received" but courier says delivered = investigate. Customer replies are fixed templates |
| 3 | **Dispute (chargeback)** | `POST /webhook/storeops-dispute` | Writes the rebuttal, using only the evidence it is given | Collects the evidence (tracking, delivery, signature, customer messages), **scores it out of 100** and recommends fight or accept |
| 4 | **Product listing** | `POST /webhook/storeops-product` | Writes title, description, bullets, SEO text and tags from the product facts | Checks lengths and **banned claims** ("best", "cure", "guaranteed"…), marks the draft ready or needing fixes |
| 5 | **Daily report** | Every day 8:00 Manila, or `POST /webhook/storeops-report` | Explains the numbers in 2–3 plain-English bullets | **Calculates every KPI** (revenue, orders, AOV, ad spend, ROAS, top product, change vs the day before). ROAS below 2.0 goes to the urgent channel |
| 6 | **Stock & reorder** | Every day 9:00 Manila, or `POST /webhook/storeops-stock` | Drafts one purchase email per supplier | Days of stock left vs supplier lead time + 7 days, and the **reorder quantity** (45 days of cover). Rejects the AI's email if it changed or dropped a quantity |
| 7 | **Content scripts** | `POST /webhook/storeops-content` | Writes a TikTok / Reels / Shorts script: hook, shots, voiceover, on-screen text, CTA, caption, hashtags | Speaking time vs the platform limit (about 2.5 words per second), hook length, on-screen text length, banned claims, and that **every price in the script is the real price** |
| 8 | **Social posting** | `POST /webhook/storeops-social` | Adapts one announcement for Facebook, Instagram, TikTok and X | Each platform's **character and hashtag limits** (X counts links as 23 characters), links (removed and replaced with "link in bio" on Instagram and TikTok), claims, prices, and **the posting time** for each platform. Posts wait for approval |
| 9 | **Dropshipping orders** | `POST /webhook/storeops-dropship` (in production: Shopify *order paid*) | Splits the customer's typed address into fields | **Rejects any address field that isn't in what the customer typed**, routes each item to its supplier or the warehouse, checks **supplier stock and margin**, writes the purchase orders and the customer message. Clean orders are auto-approved |

A seventh lane, **Mock Store API** (`GET /webhook/storeops-store`), serves Shopify-style demo data (products, orders, tracking, ad spend) so the whole system runs without a real store. Every agent reads the store through it (orders, products with specs, dropship suppliers), so going live means pointing those HTTP Request nodes at the Shopify Admin API.

## How it works

```mermaid
flowchart LR
    subgraph Triggers
      W1[Ticket webhook]
      W2[Refund webhook]
      W3[Dispute webhook]
      W4[Product webhook]
      S1[Daily 8:00 schedule]
      S2[Daily 9:00 schedule]
      W5[Content webhook]
      W6[Social webhook]
      W7[Order paid webhook]
    end
    API[(Mock Store API<br/>orders · products · ads)]
    W1 --> A1[Support triage]
    W2 --> A2[Refund]
    A1 -- refund or damage --> A2
    W3 --> A3[Dispute]
    W4 --> A4[Listing]
    S1 --> A5[Daily report]
    S2 --> A6[Stock & reorder]
    W5 --> A7[Content scripts]
    W6 --> A8[Social posting]
    W7 --> A9[Dropshipping]
    A1 & A2 & A3 & A5 & A6 & A7 & A8 & A9 -.reads.-> API
    A1 & A2 & A3 & A4 & A5 & A6 & A7 & A8 & A9 --> LOG[Google Sheets<br/>Activity log]
    LOG --> SL{Slack}
    SL --> C1["#storeops"]
    SL --> C2["#storeops-urgent"]
```

Inside every agent:

| Step | Node | Why |
|---|---|---|
| 1 | **Webhook / Schedule** | Each agent can run on its own trigger or be called by another agent. |
| 2 | **HTTP Request** to the store API | The AI only sees real order data, so it can't invent a tracking number or a delivery date. |
| 3 | **Code: build context** | Builds the prompt from the store data. For disputes and stock, this is also where the evidence score and reorder quantities are calculated. |
| 4 | **Google Gemini** | Returns JSON only. Retries 3 times, 5 s apart, then continues even if the AI is down. |
| 5 | **Code: decide** | Validates the AI reply, applies the business rules, picks the Slack channel and builds the log row. Falls back to safe defaults if the AI reply is missing or broken. |
| 6 | **Google Sheets** | Appends `time · agent · ref · decision · status · summary · ai_parsed` to one Activity log. |
| 7 | **Slack** | Posts the result to `#storeops`, or `#storeops-urgent` when a person needs to act soon. |

## Results

All 15 test events in [`test-agents.ps1`](test-agents.ps1) ran successfully against the live workflow with real Gemini calls, including the Support → Refund hand-off. The decisions below come from the rules in code, so they are the same on every run; the AI's wording, summaries and drafts vary.

| Agent | Test event | Decision | Channel |
|---|---|---|---|
| Support | James: kettle ordered 9 days ago, tracking stuck | where is my order, **urgent** (rule: parcel stuck in transit over 7 days) | #storeops-urgent |
| Support → Refund | Maria: pour-over dripper arrived cracked | damaged item → handed to Refund → **auto-approved** refund ($34, under the $50 limit) | #storeops |
| Support | Paolo: does the grinder work for espresso? | product question; the reply answers from the catalog ("not fine or consistent enough for espresso machines") | #storeops |
| Refund | Ana: grinder handle broke, delivered 45 days ago | **deny** (outside the 30-day window), reply offers repair or replacement | #storeops |
| Refund | Lisa: "never received", courier says delivered | **investigate** (possible dispute risk) | #storeops |
| Refund | Request with an email that doesn't match the order | **escalate** to a person | #storeops-urgent |
| Dispute | "Item not received" chargeback on a signed delivery | evidence **strong (100/100)**: tracking, delivery, signature and a customer message after delivery; rebuttal drafted | #storeops-urgent |
| Listing | New Cold Drip Tower product | title, description, bullets, SEO and tags drafted and checked | #storeops |
| Report | Run now | revenue, orders, AOV, ROAS vs previous day, with AI commentary | #storeops (urgent if ROAS < 2.0) |
| Stock | Run now | low-stock items grouped by supplier, reorder quantities calculated, one email draft per supplier | #storeops-urgent if an item sells out before restock |

| Content | TikTok script for the Portable Espresso Maker | 3-scene script, ~24 s, passed every check. In an offline test, a script that said "$49" for a $59 product was flagged | #storeops |
| Social | Launch announcement for the Portable Espresso Maker | 4 posts, all within limits (X: 226/280), "link in bio" on Instagram and TikTok, each scheduled for that platform's time | #storeops |
| Dropship | Order 1006: espresso maker (dropship) + beans (warehouse) | **auto-approved**: PO to BrewDirect, beans ship from the warehouse, 37% margin, customer told 5-8 days | #storeops |
| Dropship | Order 1007: 2 mug sets, supplier has 0 | **hold**, customer told about the delay | #storeops-urgent |
| Dropship | Order 1008: "near the sari-sari store, purok 3 bacolod" | **hold**: no postal code, province or phone, so the customer is asked for the full address. Also flags that the $15 price is below the $16 cost. In an offline test with a looser prompt, the AI made up a postal code and a province and code rejected both | #storeops-urgent |

**Fixed after the first live run:** the Support agent used to hedge on product questions (*"it depends on the specific model you are looking at"*) because it only saw order data. It now also gets the product catalog with specs, and answers directly.

## Design decisions

- **The AI is never trusted with facts it wasn't given.** In the dropshipping agent, every address field the AI returns is checked against what the customer actually typed. A guessed postal code or province is rejected rather than sent to a supplier.
- **The AI never decides money.** Refund approval, dispute strength, KPIs and reorder quantities are all calculated in code. The AI only classifies and writes, so a wrong AI answer can't refund the wrong order or reorder 10,000 units.
- **Answers come from store data, not the model.** Support replies are drafted from the order record, and dispute rebuttals are written only from the evidence list the code collected.
- **The AI's output is checked before anyone sees it.** Unknown categories fall back to safe defaults, listings are checked for length and banned claims, and a supplier email that changed a quantity is replaced with a template.
- **People approve anything risky.** Reply drafts, rebuttals, supplier emails and refunds above the limit are posted with "approve before sending". Only small, clear-cut refunds are auto-approved.
- **Nothing is lost when the AI is down.** Every Gemini node retries, then continues. Each "decide" step has a fallback, the event is still logged with `ai_parsed = FALSE` and still reaches Slack for a person.
- **The right model for each step.** Routine classification uses **Gemini 3.5 Flash-Lite** (fast, cheap, a high free quota). The two steps where writing quality matters most, the support reply and the dispute rebuttal, use stronger Flash models. They use two different models so the free-tier daily limits are spread out.
- **One audit log for every agent.** Every decision is written to the same Google Sheet, so the owner can see what the system did and why.
- **Agents call each other.** Support hands refund and damage tickets to the Refund agent over its webhook, the same way an outside system would.
- **Generated, not hand-clicked.** [`build.py`](build.py) generates the n8n workflow from the JavaScript files in [`code/`](code), so the code is readable, diffable and reviewable outside n8n.

## Run it yourself

**Requirements:** n8n (self-hosted or cloud), a Google Gemini API key, a Google Cloud OAuth client with the Sheets and Drive APIs enabled, and a Slack workspace.

1. **Google Sheet:** create a sheet whose first tab has these headers in row 1:
   `time | agent | ref | decision | status | summary | ai_parsed`
2. **Generate the workflow** with your sheet's ID (the long ID in the sheet's URL):

   ```bash
   python build.py YOUR_SHEET_ID
   ```

   Or import the included `storeops-ai.json` and change the sheet in each *log* node.
3. **Import** `storeops-ai.json` into n8n (⋯ menu → Import from File).
4. **Credentials:** select your *Google Gemini (PaLM) API*, *Google Sheets OAuth2* and *Slack API* credentials in the Gemini, log and Slack nodes.
5. **Slack:** create `#storeops` and `#storeops-urgent`, and add your Slack app (bot scope `chat:write`) to both.
6. **Publish** the workflow, then send the test events from PowerShell:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\test-agents.ps1          # all agents
   powershell -ExecutionPolicy Bypass -File .\test-agents.ps1 refund   # one agent
   ```

   Options: `ticket`, `refund`, `dispute`, `product`, `report`, `stock`, `content`, `social`, `dropship`.

## Files

| File | Purpose |
|---|---|
| `storeops-ai.json` | The n8n workflow export (83 nodes). It contains no API keys or tokens, only credential names. |
| `build.py` | Generates `storeops-ai.json`: nodes, prompts, model choice per step and the sticky notes on the canvas. |
| `code/` | Every Code node as a separate, commented JavaScript file: the mock store API, the context builders and the rule engines. |
| `test-agents.ps1` | Sends the 15 test events to the agents. |
| `loom-script.md` | Plan for recording the demo video. |

## Possible next steps

- Connect the social agent to the Meta Graph API, TikTok and X APIs after approval, and the dropship agent to the supplier's order API.
- Slack buttons to approve or reject a draft, so approval sends the email or issues the refund.
- Swap the mock store for the Shopify Admin API and a real payment processor's dispute API.
- An Error Trigger workflow that alerts Slack when any run fails.
