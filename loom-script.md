# Loom recording plan: StoreOps AI (about 4 minutes)

## 1. Prep (10 min)

- [ ] n8n is running and the **StoreOps AI (Kapé & Co.)** workflow shows **Published**.
- [ ] Slack: clear old test messages from `#storeops` and `#storeops-urgent` (or scroll so only the new ones show), and mute notifications.
- [ ] Google Sheet: the Activity log is open on the first tab.
- [ ] A PowerShell window open in `C:\Users\EC\n8n\storeops-ai` (in File Explorer, type `powershell` in the address bar).
- [ ] Close anything that shows keys, credentials, email or personal info.
- [ ] Windows **Do Not Disturb** on (Win+N → bell icon).
- [ ] **One Chrome window, tabs in this order** (jump with Ctrl+1…5): 1 n8n canvas · 2 Slack `#storeops-urgent` · 3 Slack `#storeops` · 4 Activity log Sheet · 5 GitHub repo.
- [ ] **Practice run:** send `.\test-agents.ps1 ticket` once, check the 3 messages land in Slack, then clear them.

## 2. Scenes: what to show and what to say

Talk naturally. These are the points to hit, not a script to read.

### Scene 1: the problem (0:00–0:25), n8n canvas zoomed out (Ctrl+1)
> "Hi, I'm Eugene. This is StoreOps AI, a set of six AI agents I built in n8n that run the back office of a small online store: support tickets, refunds, chargebacks, product listings, a daily sales report and stock reorders. A small shop owner does all of this by hand every day."

### Scene 2: the pattern and the main rule (0:25–1:10), zoom into the Support lane, then the Refund lane
> "Every agent follows the same pattern: a trigger, it pulls the real order data, Gemini reads and drafts, then a Code node applies the business rules, logs it to Google Sheets and posts to Slack.
> The key design rule is: **the AI writes, code decides.** In the Refund agent, the AI only classifies the reason. The refund policy itself, the 30-day window, the $50 auto-approve limit, the email check, is plain code. So the AI can never refund the wrong order or promise something we can't do."

### Scene 3: live demo, support hand-off (1:10–2:10)
Switch to PowerShell and run:

```powershell
.\test-agents.ps1 ticket
```

> "I'm sending three customer messages. James is angry because his kettle has been stuck in transit for 9 days. Maria's dripper arrived cracked. Paolo has a product question."

Ctrl+2 (`#storeops-urgent`):
> "James went to the urgent channel. The parcel has been stuck over a week, so a rule marks it urgent no matter what the AI says, and there's a reply drafted from the real tracking data, waiting for approval."

Ctrl+3 (`#storeops`):
> "Maria's ticket was a damaged item, so the Support agent handed it straight to the Refund agent. The order is $34, under the auto-approve limit, so the refund was approved automatically with a template reply."

### Scene 4: dispute (2:10–2:50)
Run `.\test-agents.ps1 dispute`, then Ctrl+2.
> "Now a chargeback: the customer told their bank the item never arrived. The agent collects the evidence, tracking, delivery, a signature and a message the customer sent *after* delivery, and scores it in code: 100 out of 100. Then the AI writes the rebuttal using only that evidence."

### Scene 5: the audit log and failure handling (2:50–3:25), Ctrl+4
> "Every decision from every agent lands in one log: which agent, what it decided, the status, and whether the AI answer was used. If Gemini is down, each agent retries, then falls back to safe defaults. The event is still logged here as FALSE and still reaches Slack for a person, so nothing gets lost."

### Scene 6: close (3:25–3:50), Ctrl+5 on the GitHub README
> "The daily report and the stock agent run on a schedule each morning. The workflow, all the code and a setup guide are on my GitHub. Next I'm adding content, social posting and dropshipping agents. Thanks for watching."

## 3. Recording tips

- **Mistake mid-take?** Pause for 2 seconds and repeat the sentence, then cut it in Loom (**Edit → Trim**).
- **A message didn't arrive within ~20 s?** Gemini may be busy. Stop, wait a minute and resend; don't record a fallback as the main demo.
- **"failed" in PowerShell?** n8n isn't running or the workflow isn't published.
- After recording, paste the Loom link at the top of the README, under the first paragraph.
