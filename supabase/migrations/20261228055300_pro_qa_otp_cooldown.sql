alter table public.alta_clientes add column if not exists otp_send_after timestamptz;
comment on column public.alta_clientes.otp_send_after is 'Server-enforced minimum resend interval for Pro QA direct OTP; native production flow does not use it.';
