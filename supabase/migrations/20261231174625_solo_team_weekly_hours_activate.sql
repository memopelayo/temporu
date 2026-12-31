-- Activate only after public and owner clients are published.
alter table public.staff drop constraint staff_weekly_hours_release_pending;
