# Scholarivo Local Authentication

## Current development login

Scholarivo currently uses a simulated local-development session. It is not server-authenticated and does not validate against Supabase or another remote identity provider.

The fixed development account is:

- Email: `dr.james@msu.edu.my`
- Password: `demo1234`
- Local scholar: Muhammad Ahmad

In a development build, either enter those credentials at `/admin/login` or select **Continue as Demo Scholar**. Both paths use the same local prototype session and open the existing Muhammad Ahmad scholar workspace. A safe internal `returnTo` path is honored; otherwise login opens `/admin`.

## Session and logout

Successful development login stores the string `"true"` in:

`sessionStorage["scholarivo_local_authenticated_session"]`

The session therefore belongs to the current browser tab session rather than persistent account storage. Signing out removes that key and updates the authentication context immediately. Protected scholar and owner layouts then redirect to `/admin/login`.

## Production boundary

The fixed account, credential login, and **Continue as Demo Scholar** action are accepted only when `import.meta.env.DEV` is true. A production build fails closed because Scholarivo does not yet have server-backed authentication. No production password, service-role key, or remote credential is stored here.

Production deployment requires a server-backed identity provider, authenticated sessions, authorization checks, and database policies before scholar or owner workspaces can be enabled.
