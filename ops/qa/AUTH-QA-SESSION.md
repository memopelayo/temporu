# Auth QA session — 27 December 2026
Project Temporu-Test rtvtfhdwfemyjfqjpnrm only; production prohibited.
- Integration cb694320d756b41dce5db25b5b682f7e8541ded3 passed GitHub Actions 52081201835.
- Browser panel verified custom Brevo SMTP enabled, email confirmation enabled, anonymous login disabled, signup enabled. Both booking-router and Pro QA exact confirmation/recovery redirects already present; retain booking-router shared default Site URL.
- Confirm signup previously used legacy token-hash link without visible OTP. Changed QA only to a single contiguous {{ .Token }}, subject "Tu código de verificación de Temporu", retaining existing QA assets and removing previous token-hash CTA. This is a QA-adapted existing HTML, not the exact production repo template. Dashboard confirmed successful template update.
- Email OTP length previously 8, now 6; dashboard confirmed settings update. Kept existing expiry 3600 seconds. No production settings changed.
- Leaked password protection is restricted to paid Supabase plan; do not upgrade without owner approval.
- Recipient approved by owner for QA only; address and any auth token/password excluded from Git. Existing QA_EMAIL_ALLOWLIST present and not assumed equal to new address; do not silently overwrite prior tester list. Need explicit authorization for replacement because old value is not retrievable. Master QA login is required for actual alta-cliente tests. No recipient mail, real OTP, real invitation, or recovery delivery claimed yet.
