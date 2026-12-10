# Fire demo events at every StoreOps AI agent.
# Usage:  .\test-agents.ps1            (all agents)
#         .\test-agents.ps1 refund     (one agent: ticket, refund, dispute, product, report, stock, content, social, dropship)
param([string]$Only = "")
$base = "http://localhost:5678/webhook"

function Send($path, $body) {
  $json = $body | ConvertTo-Json -Depth 5
  Write-Host "POST /$path" -ForegroundColor Cyan
  try { Invoke-RestMethod -Method Post -Uri "$base/$path" -ContentType "application/json" -Body $json | Out-Null; Write-Host "  sent" -ForegroundColor Green }
  catch { Write-Host "  failed: $($_.Exception.Message)" -ForegroundColor Red }
  Start-Sleep -Seconds 2
}

if ($Only -in "", "ticket") {
  Send "storeops-ticket" @{ name = "James Reyes"; email = "james.reyes@example.com"; order_number = "#1002"; message = "Where is my kettle?? I ordered it 9 days ago and tracking hasn't moved in a week. This is ridiculous." }
  Send "storeops-ticket" @{ name = "Maria Santos"; email = "maria.santos@example.com"; order_number = "1001"; message = "Hi, my pour-over dripper arrived cracked. Can I get a refund please?" }
  Send "storeops-ticket" @{ name = "Paolo Garcia"; email = "paolo.garcia@example.com"; order_number = ""; message = "Does the hand grinder work for espresso fine grind?" }
}
if ($Only -in "", "refund") {
  Send "storeops-refund" @{ order_number = "1003"; email = "ana.cruz@example.com"; reason = "The grinder handle broke" }
  Send "storeops-refund" @{ order_number = "1005"; email = "lisa.tan@example.com"; reason = "I never received my French press" }
  Send "storeops-refund" @{ order_number = "1004"; email = "someone.else@example.com"; reason = "Changed my mind" }
}
if ($Only -in "", "dispute") {
  Send "storeops-dispute" @{ order_number = "1004"; reason = "Item not received"; amount = 75; respond_by = (Get-Date).AddDays(10).ToString("yyyy-MM-dd") }
}
if ($Only -in "", "product") {
  Send "storeops-product" @{ sku = "KC-CD-09"; name = "Cold Drip Tower"; material = "borosilicate glass, acacia wood frame"; size = "600 ml, 62 cm tall"; price = 89; notes = "8-12 hour slow drip, adjustable valve, makes cold brew concentrate" }
}
if ($Only -in "", "report") { Send "storeops-report" @{} }
if ($Only -in "", "stock")  { Send "storeops-stock" @{} }
if ($Only -in "", "content") {
  Send "storeops-content" @{ sku = "KC-DS-10"; platform = "tiktok"; angle = "making real espresso at the beach with no plug" }
}
if ($Only -in "", "social") {
  Send "storeops-social" @{ sku = "KC-DS-10"; message = "New in store: the Portable Espresso Maker. Real espresso anywhere, no batteries, `$59." }
}
if ($Only -in "", "dropship") {
  Send "storeops-dropship" @{ order_number = "1006" }   # clean order: auto-approved PO
  Send "storeops-dropship" @{ order_number = "1007" }   # supplier out of stock: hold
  Send "storeops-dropship" @{ order_number = "1008" }   # incomplete address + below-cost price
}
Write-Host "Done. Check Slack (#storeops, #storeops-urgent) and the Activity Log sheet." -ForegroundColor Yellow
