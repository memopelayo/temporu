# QA Auth email templates
2027-01-01: Temporu-Test only. Recovery subject: Crea o recupera tu contraseña · Temporu.
Preserve the provider token hash and type in the fragment. Use the exact approved Pro QA recovery destination if RedirectTo matches, otherwise the existing legacy QA recovery page:
```
{{ if eq .RedirectTo "https://temporu-pro-test.memopelayo.workers.dev/alta/recuperar.html" }}{{ .RedirectTo }}{{ else }}https://temporu-booking-router-test.memopelayo.workers.dev/alta/recuperar.html{{ end }}#type=recovery&amp;token_hash={{ .TokenHash }}
```
CTA: Elegir mi contraseña. Assets on the current Pro QA host. Signup OTP template and Team invitation unchanged. New Pro invitation and direct QA OTP layouts use the existing shared correo-layout module. Production templates untouched. Real inbox verification remains pending.

## Account security, QA only
- Secure password change and require current password enabled in the Email provider. Recovery sessions are exempt from current-password requirement. The account security UI handles provider reauthentication codes.
- Auth database audit log storage enabled. User-facing overview filters to the verified account, last 30 days / 20 events (not deletion/retention policy).
- Password changed notification enabled: `Tu contraseña ha cambiado · Temporu`. Branded QA HTML, no credentials or token in the notification, fixed QA recovery link.
- Reauthentication template: `Verifica tu identidad · Temporu`, branded QA HTML with `{{ .Token }}` in body (not subject). No test email sent yet.
- No production changes. Master role still verified server-side; mandatory MFA is not enabled. QA only because existing app entry links are under the passkeys feature flag.
