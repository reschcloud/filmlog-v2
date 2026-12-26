# 0051 – Password-only login again, with the sign-in form of pishow

- Status: accepted
- Date: 2026-12-26
- Supersedes: ADR-0050 (login with username and password); its 30-day "remember" default continues

## Context

There is one user, so a username adds no protection (ADR-0036). ADR-0050 brought the field back.
The reason was that Strongbox offered no AutoFill on the iPhone with the password-only form. The
operator does not want the field.

The sibling project pishow has a password-only form without any username field, and Strongbox
does offer AutoFill there. The form of ADR-0036 differed in its markup: the password input had no
`id`, was nested in its `<label>`, and a `hidden` username input stood before it. How iOS
recognises sign-in forms is not documented; which difference matters is not proven.

## Decision

- **Password only**, as in ADR-0036: `POST /auth/login` takes `password` and `remember`; a
  `username` that is sent is ignored. `FILMLOG_ADMIN_PASSWORD` is the only source and applies on
  every start. `FILMLOG_ADMIN_USERNAME` is removed; a leftover line in `.env` is ignored.
- Migration `0004` drops `users.username`; sessions and API tokens stay.
- **The form follows pishow:** `<label for="password">` next to
  `<input id="password" name="password" type="password" autocomplete="current-password">`, and no
  username field, not even a hidden one.
- "Angemeldet bleiben" stays at 30 days (`FILMLOG_SESSION_DAYS`).

## Consequences

- One thing to type and to configure. A custom username stops having an effect; nobody is signed out.
- The effect on AutoFill can only be checked on an iPhone (see `docs/backlog.md`). Remaining
  differences from pishow: the form is rendered by script and sent with `fetch`, and it has a checkbox.

## Alternatives considered

- **Keep the username field (ADR-0050):** works with AutoFill, but asks for a value without use.
- **Hidden username field (ADR-0036):** was in place when AutoFill did not work.
