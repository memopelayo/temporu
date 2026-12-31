-- Only before timetable release; check that all weekly_hours are null.
alter table public.staff drop constraint staff_weekly_hours_release_pending;
alter table public.staff drop constraint staff_weekly_hours_valid;
alter table public.staff drop column weekly_hours;
drop function temporu_team_private.weekly_hours_allow(jsonb,date,integer,integer);
drop function temporu_team_private.weekly_hours_valid(jsonb);
