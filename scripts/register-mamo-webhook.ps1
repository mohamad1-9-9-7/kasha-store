# Registers the Mamo SANDBOX webhook for the Kashkha backend.
# Asks for two values (hidden input), calls Mamo, and copies signing_secret to the clipboard.
# Nothing is written to disk. The key is only sent to the Mamo sandbox.

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = 'Tls12'

$url  = 'https://kashkha-backend.onrender.com/api/mamo/webhook'
# Keep only visible ASCII. Pasted values often carry hidden control or zero-width characters,
# and those make the Authorization header invalid.
$key  = ([Net.NetworkCredential]::new('', (Read-Host 'Paste the Mamo SANDBOX key, then Enter' -AsSecureString)).Password) -replace '[^\x21-\x7E]', ''
$auth = ([Net.NetworkCredential]::new('', (Read-Host 'Paste MAMO_WEBHOOK_AUTH_HEADER (same value as on Render), then Enter' -AsSecureString)).Password) -replace '[^\x21-\x7E]', ''

Write-Host "Key length: $($key.Length)   Header length: $($auth.Length)   (lengths only, not the values)"
if ($key.Length -lt 10 -or $auth.Length -lt 10) { throw 'One of the values is empty or too short. Run the script again and paste it once.' }

$body = @{
  url            = $url
  auth_header    = $auth
  enabled_events = @('payment.succeeded', 'payment.failed')
} | ConvertTo-Json

try {
  $r = Invoke-RestMethod -Method Post `
    -Uri 'https://sandbox.dev.business.mamopay.com/manage_api/v1/webhooks' `
    -Headers @{ Authorization = "Bearer $key" } `
    -ContentType 'application/json' `
    -Body $body

  if ($r.signing_secret) {
    Set-Clipboard -Value $r.signing_secret
    Write-Host 'OK. signing_secret is copied to the clipboard. Paste it on Render as MAMO_WEBHOOK_SIGNING_SECRET, then Save.' -ForegroundColor Green
  } else {
    Write-Host 'Registered, but no signing_secret came back: this URL was already registered. Delete the webhook in Mamo and run this again.' -ForegroundColor Yellow
  }
} catch {
  Write-Host "ERROR: $($_.Exception.Message)" -ForegroundColor Red
  if ($_.ErrorDetails.Message) { Write-Host $_.ErrorDetails.Message }
}
