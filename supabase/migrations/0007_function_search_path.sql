-- Pin search_path on the remaining functions (Supabase security advisor 0011).
alter function public.fy_label(timestamptz) set search_path = public;
alter function public.bookings_no_clash() set search_path = public;
