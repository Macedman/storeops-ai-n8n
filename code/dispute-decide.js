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

const ai = aiJson($json);
const c = $('Dispute: collect evidence').item.json;
const strength = c.score >= 80 ? 'strong' : c.score >= 50 ? 'medium' : 'weak';
const recommend = strength === 'weak' ? 'accept (refund) — evidence too thin to win' : 'fight with the rebuttal below';
const missing = c.evidence.filter((e) => !e.ok).map((e) => e.item);
const rebuttal = ai.rebuttal || '(AI unavailable: write the rebuttal manually from the evidence list.)';
const summary = clip(ai.summary || `Dispute on #${c.dispute.order_number}: ${c.dispute.reason}`, 200);
return {
  json: {
    ...c.dispute, score: c.score, strength, recommend, missing, rebuttal, ai_parsed: Object.keys(ai).length > 0,
    channel: '#storeops-urgent',
    log: { time: new Date().toISOString(), agent: 'dispute-builder', ref: '#' + c.dispute.order_number, decision: `${strength} (${c.score}/100): ${recommend}`, status: 'needs_approval', summary, ai_parsed: Object.keys(ai).length > 0 },
    slack_text: `⚖️ *Payment dispute* · order #${c.dispute.order_number} · $${c.dispute.amount} · "${c.dispute.reason}"${c.dispute.respond_by ? ' · respond by ' + c.dispute.respond_by : ''}\n*Evidence:* ${strength} (${c.score}/100)\n${c.evidence.map((e) => `${e.ok ? '✅' : '❌'} ${e.item}${e.ok && e.detail ? ': ' + clip(e.detail, 90) : ''}`).join('\n')}\n*Recommendation:* ${recommend}\n*Draft rebuttal (approve before submitting):*\n>${rebuttal.replace(/\n/g, '\n>')}`,
  },
};
