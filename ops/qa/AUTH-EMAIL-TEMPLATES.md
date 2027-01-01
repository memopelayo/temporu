# QA Auth email templates
2027-01-01: Temporu-Test only. Recovery subject: Crea o recupera tu contraseña · Temporu.
Preserve the provider token hash and type in the fragment. Use the exact approved Pro QA recovery destination if RedirectTo matches, otherwise the existing legacy QA recovery page:
```
{{ if eq .RedirectTo "https://temporu-pro-test.memopelayo.workers.dev/alta/recuperar.html" }}{{ .RedirectTo }}{{ else }}https://temporu-booking-router-test.memopelayo.workers.dev/alta/recuperar.html{{ end }}#type=recovery&amp;token_hash={{ .TokenHash }}
```
CTA: Elegir mi contraseña. Assets on the current Pro QA host. Signup OTP template and Team invitation unchanged. New Pro invitation and direct QA OTP layouts use the existing shared correo-layout module. Production templates untouched. Real inbox verification remains pending.
