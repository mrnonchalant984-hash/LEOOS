import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('Team invitations reserve seats and store only a token hash', async () => {
  const migration = await read('supabase/migrations/20261130172000_team_invitations.sql');
  assert.match(migration, /add column if not exists token_hash text/);
  assert.match(migration, /create_team_invitation/);
  assert.match(migration, /accept_team_invitation/);
  const seatMigration = await read('supabase/migrations/20261130170000_team_limits_atomic.sql');
  assert.match(seatMigration, /current_seats \+ pending_seats >= p_seat_limit/);
  assert.match(migration, /current_seats \+ pending_seats >= p_seat_limit/);
  assert.match(migration, /invitation_email_mismatch/);
  assert.match(migration, /expires_at > now\(\)/);
  assert.match(migration, /token_hash = null/);
});

test('Invitation creation sends or returns a secure seven-day invite link', async () => {
  const route = await read('app/api/organizations/[id]/invitations/route.ts');
  assert.match(route, /randomBytes\(32\)/);
  assert.match(route, /createHash\('sha256'\)/);
  assert.match(route, /rpc\('create_team_invitation'/);
  assert.match(route, /sendSmtpMail/);
  assert.match(route, /api\.resend\.com\/emails/);
  assert.match(route, /invite_url/);
  assert.match(route, /team-invitations/);
  assert.match(route, /export async function DELETE/);
  assert.match(route, /is\('accepted_at', null\)/);
});

test('Invitation acceptance requires authenticated verified matching email', async () => {
  const route = await read('app/api/organizations/invitations/accept/route.ts');
  assert.match(route, /email_confirmed_at/);
  assert.match(route, /createHash\('sha256'\)/);
  assert.match(route, /rpc\('accept_team_invitation'/);
  assert.match(route, /invitation_email_mismatch/);
  const page = await read('app/invite/page.tsx');
  assert.match(page, /Accept invitation/);
  assert.match(page, /Sign in or create an account/);
  assert.match(page, /verified email address/);
});

test('Organizations UI supports both existing-account adds and new-account invites', async () => {
  const page = await read('app/organizations/page.tsx');
  assert.match(page, /Add a teammate/);
  assert.match(page, /Invite a new account/);
  assert.match(page, /Create secure invitation/);
  assert.match(page, /Copy invitation link/);
  assert.match(page, /Pending invitations/);
  assert.match(page, /revokeInvitation/);
  assert.match(page, /invitation link/);
});
