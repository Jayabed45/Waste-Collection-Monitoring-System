# Authentication setup and verification

## Configure the development project in the Dashboard

1. In SQL Editor, run [phase2_auth.sql](phase2_auth.sql) against the existing foundation. It adds the administrator-only account management function. The existing signup trigger creates each profile as a pending resident, independent of client metadata.
2. In Authentication, enable Email/Password, allow new users, and **disable** email confirmation (Confirm email off) while email verification is disabled. In the **Reset password** email template include the recovery code, e.g. `Your recovery code is {{ .Token }}`. The mobile flow uses that code in the existing password field. The default link-only recovery template cannot complete this flow.
3. For administrator-initiated invitations, deploy [manage-users/index.ts](functions/manage-users/index.ts) using **Edge Functions → Deploy a new function → Via Editor**, named `manage-users`. The function validates the bearer token with Supabase Auth and checks the caller's active membership through RLS before accessing the server-only invitation API. If using asymmetric Auth signing keys, disable the gateway's legacy JWT verification for this function; the function performs its own verification. Keep privileged keys in Supabase.
4. Bootstrap the first admin from SQL Editor using that person's Auth user UUID. Subsequent approvals use the authenticated administrator RPC.

```sql
update public.profiles set role = 'admin', status = 'active'
where id = '<first-admin-uuid>'::uuid;
```

## Account workflow

- **Resident:** Open Create account from login, enter name, email, password and confirmation, then submit. The account awaits administrator approval.
- **Collector or additional admin:** An active admin can call `inviteAccount(client, email)` to send an invitation, or approve an existing signup by calling `provisionAccount(client, userId, 'collector', 'active')` or using `'admin'`. Invitees may use password recovery to establish a password. The admin must use their own signed-in client for provisioning. No role is granted merely by sending an invitation.
- **Sign-in:** The shared login service supports active residents, collectors and admins. The existing dashboard requires an active admin. Resident and collector destinations are outside Phase 2.
- **Password reset:** Enter email on login, tap Forgot password, enter the emailed code in Password, and tap Forgot password again. Enter the new password and tap again. Recovery operates in an isolated session. Changing email cancels the local flow.
- **Session:** Remember me uses persistent storage. Unchecked sessions use memory. Native foregrounding starts refresh and revalidates admin membership. Logout ends the current device session. Database policies check the caller's current profile independently of UI state.

## Tests

Run [foundation.sql](tests/foundation.sql) and [auth_roles.sql](tests/auth_roles.sql) individually in a development project's SQL Editor. Both roll back their fixtures. They exercise the signup trigger, resident and collector isolation, active admin grants, refused self-management, suspended accounts, and anonymous access.

With Node 24 or newer, run `node --test --test-isolation=none scripts/test-auth.mjs` for SDK tests with simulated Auth/PostgREST responses. For a hosted end-to-end check, use separate development inboxes, approve each intended role, and exercise signup, recovery, login, relaunch, and logout. Verify that only the active admin enters the dashboard. No hosted accounts are created by the automated tests.
