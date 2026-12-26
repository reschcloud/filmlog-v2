# 0050 – Login with username and password from `.env`, 30-day remember option

- Status: superseded by [0051](0051-password-only-login-with-pishow-form.md)
- Date: 2026-12-15
- Supersedes: ADR-0036 (login without a username); the password-from-`.env` part continues

## Context

ADR-0036 removed the username field and made login password-only, with the single user row in
`users` synced from `FILMLOG_ADMIN_PASSWORD` on every start. The operator wants the username field
back, configured in the same way as the password via `.env`, and the "Angemeldet bleiben"
checkbox should last 30 days instead of 90.

## Decision

- **Username and password come from `.env`.** `FILMLOG_ADMIN_USERNAME` (default `admin` in
  `.env.example`) and `FILMLOG_ADMIN_PASSWORD` are the only sources. On every start
  `auth.sync_credentials` writes both to the single `users` row (migration `0003` re-adds
  `users.username`). If either changes, all browser sessions are deleted; API tokens stay valid.
  If neither changes, sessions remain.
- **Login requires both.** `POST /auth/login` takes `username`, `password` and `remember`
  (default `true`). A wrong username and a wrong password both answer `401` with the neutral
  message "Benutzername oder Passwort falsch."; both checks always run to keep timing similar.
  Rate limiting stays per IP, not per username, so varying usernames cannot bypass it.
- **Unusable configuration blocks login, not startup.** Missing or blank username, more than
  100 characters, a placeholder (`change-me`, `bitte-aendern`), or an unusable password make
  `POST /auth/login` answer `503` with the variable to fix in `.env`; the log names the reason
  and the database stays unchanged. API tokens keep working.
- **Login page:** visible username field (`autocomplete="username"`) and the checkbox
  "Angemeldet bleiben". With the checkbox the session lasts `FILMLOG_SESSION_DAYS` days (default
  now **30**); without it `FILMLOG_SESSION_HOURS_SHORT` hours (12). No credential change in the
  UI or CLI.
- **setup.sh** asks for the username (empty keeps `admin`) during install, shows username and
  password at the end, and warns after an update if either is missing, too long/short or a
  placeholder. `setup.sh update` adds `FILMLOG_ADMIN_USERNAME=admin` to existing `.env` files via
  the new `.env.example` key.

## Consequences

- Existing installations keep their password and sessions after the update unless the newly
  added `FILMLOG_ADMIN_USERNAME` differs from the backfilled `admin`; operators who do not use
  `setup.sh` must add the variable themselves, otherwise login is blocked with a clear message.
- The username is not a security boundary; Argon2, the rate limit and TLS remain the protection.
- Password managers can store username and password under the real username again.

## Alternatives considered

- **Password-only login (ADR-0036):** rejected because the operator explicitly wants the
  username field back.
- **Fixed username in code:** rejected; credentials should stay configurable in `.env`.
- **Rate limit per IP and username:** rejected; with one user and a known-or-guessable name it
  adds no protection and allows bypassing the limit by sending varied names.
