# Three Fingers administrator setup

Public visitors cannot claim administrator access. The curator desk is restricted to one owner account configured by the site operator.

## Configure the owner

1. In the production hosting environment, set the server-only variable `THREE_FINGERS_ADMIN_EMAIL` to the exact email address of the owner account. Do not prefix it with `VITE_` and do not expose it in client-side configuration.
2. Make sure sign-in is enabled and the owner signs in using that account. The authentication provider must mark the account email as verified; unverified email accounts are not eligible.
3. Complete the required Three Fingers profile setup for that account.
4. Open `/admin` while signed in as the configured owner and select **Activate owner access**.
5. Confirm the curator desk opens. Other accounts cannot use administrator endpoints, even if a legacy database row still has `is_admin = true`.

If `THREE_FINGERS_ADMIN_EMAIL` is missing or invalid, no account can activate or use administrator access. Configure the variable on the server and restart/redeploy the application.

## Security notes

- Never commit the owner's email to source control or put the variable in a `VITE_*` variable.
- Do not restore the public “first user claims admin” workflow.
- Administrator API operations verify the authenticated user's email against the server-side allowlist and also require the profile's admin flag.
- Activating the configured owner clears legacy administrator flags from other profiles.
- Use a verified, secured owner identity and enable multi-factor authentication at the identity provider where available.
