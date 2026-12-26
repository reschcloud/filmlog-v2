# 0052 – Passkeys in addition to the password

- Status: accepted
- Date: 2026-12-26

## Context

Signing in needs the password from `.env` (ADR-0051). On a phone, a passkey (Face ID, Touch ID,
device PIN or a password manager) is quicker and cannot be phished. The password must always keep
working, so that nobody is locked out. Browsers allow passkeys only on a domain name with HTTPS.

## Decision

- **Passkeys are optional and additional.** `FILMLOG_ADMIN_PASSWORD` always works (ADR-0051).
- **Server:** the library `webauthn` checks the answers (`passkeys.py`). Table `passkeys`
  (migration `0005`). Passkeys are discoverable, and user verification is required.
- **Domain without a setting:** the domain comes from the `Origin` header, which the browser sets
  and a reverse proxy does not change. It is stored with the passkey; answers are checked against
  the origin of their own request. IP addresses and plain HTTP (except `localhost`) are refused.
- **Challenges** are kept in memory, are valid once and for 5 minutes. Filmlog runs as one process.
- **Adding a passkey needs the password again**, so that an open session is not enough to create a
  lasting way in. API tokens cannot manage passkeys.
- **A new password in `.env` ends the sessions but keeps the passkeys** (operator's decision).
- **Deleting a passkey** ends the sessions that were started with it, except the current one.
- **Failed passkeys count for the same rate limit** as wrong passwords.
- **Login page:** a separate button, shown only if a passkey exists for the domain. The password
  field stays as in ADR-0051.

## Consequences

- After a possible break-in, changing the password is not enough: check the passkeys too.
- After a change of the domain, passkeys must be created again; the settings show their domain.
- `GET /auth/login/passkey` tells anyone whether a passkey exists for a domain. This is accepted.
- New dependencies at runtime: `webauthn` with `cryptography`, `pyOpenSSL`, `cbor2`, `pyasn1`.
- `0005` cannot be read by older versions: go back with `./setup.sh rollback`.

## Alternatives considered

- **Suggestions in the password field (`autocomplete="… webauthn"`):** changes the field whose
  AutoFill on iOS has just been repaired; possible later.
- **Domain as a setting in `.env`:** one more value that can be wrong, without more security here.
- **Delete passkeys when the password changes:** safer after a break-in, but all devices would
  have to be set up again after each change.
- **Own signature check:** too easy to get wrong.
