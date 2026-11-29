-- Profiles contain platform authority and 2FA secrets. They are read/written only by
-- authenticated server routes using the service role; browser roles have no direct grants.
revoke all privileges on table public.profiles from public, anon, authenticated;
