-- Existing GitHub App rows predate the server-written installation ownership binding.
-- Fail them closed until the owner reconnects through the verified OAuth + App flow.
update public.user_integrations
set
  status = 'verification_failed',
  last_verified_at = null,
  last_error_code = 'GITHUB_APP_OWNERSHIP_UNVERIFIED',
  updated_at = now()
where provider = 'github'
  and metadata ->> 'auth_method' = 'github_app'
  and (
    metadata ->> 'installation_id' is null
    or metadata ->> 'installation_account_id' is null
    or metadata ->> 'authorized_github_user_id' is null
    or metadata ->> 'authorized_github_user_login' is null
  );
