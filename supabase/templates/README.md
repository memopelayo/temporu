# Plantillas de Auth de Temporu

Estas plantillas son para **Supabase Production** (`akykvhposjgtfuferewp`). El repo no las publica solo: hay que pegarlas en el panel después de revisar el PR.

Marca: lienzo `#F9F9F7`, verde `#1B4332`, coral `#E07A5F`, filete `#D4AF6A`, tipografía Plus Jakarta Sans con respaldo del sistema.

## Mapa

| Clave Auth | Archivo | Asunto |
| --- | --- | --- |
| Confirm signup | `confirm_signup.html` | Tu código de verificación de Temporu |
| Reset password | `recovery.html` | Crea tu contraseña de Temporu |
| Change email address | `email_change.html` | Confirma tu nuevo correo de Temporu |
| Invite user | `invite.html` | Te invitaron a Temporu |

`confirm_signup.html` muestra `{{ .Token }}` como **una sola cadena de 6 dígitos**, sin partir el código en varios `<span>` o `<td>`. Hay seis recuadros visuales vacíos y el código sigue contiguo para que Gmail iOS y Apple Mail detecten el OTP.

Cada plantilla Auth usa una mascota distinta: avisos, maletín, libro y café.

`recovery.html` usa `{{ .ConfirmationURL }}` y el botón verde de Temporu.

El detalle máquina está en `auth-mapping.json`.

## Redirect URLs de producción

Authentication → URL Configuration:

- Site URL: `https://temporu.com`
- Redirect URLs exactas, sin comodines:
  - `https://temporu.com/alta/confirmacion.html`
  - `https://temporu.com/alta/recuperar.html`

El alta reenvía el correo de confirmación con `emailRedirectTo` hacia `/alta/confirmacion.html`. El correo para crear la contraseña usa `/alta/recuperar.html`.

## Cómo aplicarlas

1. Desplegar de nuevo las Edge Functions `alta-cliente`, `alta-resumen`, `cita-confirmacion` y `admin-invite`.
2. Publicar el sitio estático con `/alta/`, `/alta/confirmacion.html` y `/alta/recuperar.html`.
3. En Authentication → Email Templates, pegar cada HTML y el asunto de la tabla.
4. Confirmar OTP de 6 dígitos numéricos en Authentication → Providers → Email.
5. Guardar Site URL y las dos Redirect URLs de arriba.

Las plantillas anteriores `confirmacion.html` y `recuperacion.html` quedan como referencia del flujo por enlace.
