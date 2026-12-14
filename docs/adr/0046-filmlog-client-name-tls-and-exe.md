# ADR-0046: Filmlog client name, private CA trust and optional Windows EXE

- Status: accepted
- Date: 2026-12-14

## Context

The standalone client was called `filmlog_exif_writer` / "EXIF-Client". Its name should match the
product (`filmlog-client`). It talks to Filmlog installations that may use a private CA (for example
`resch.cloud ROOT CA`). Python's `requests` verifies against its bundled certifi trust store by
default, so those servers fail with `CERTIFICATE_VERIFY_FAILED`, even when the operating system
trusts the CA. The client also needs to work when packaged as a Windows executable.

## Decision

- Rename the client to **Filmlog-Client**: `client/filmlog_client.py`, config
  `filmlog-client.config.json` (an existing `filmlog-exif-writer.config.json` is migrated on first
  start), log `filmlog-client-log.txt`, download `filmlog-client.zip`.
- Keep certificate verification on. Add the optional config key `ca_certificate` pointing to a PEM
  root certificate (relative paths resolve from the config directory). `verify_ssl: false` stays a
  fallback only.
- On `SSLError` the client prints a hint about `ca_certificate` and exits. It does not try to
  install certificates into the operating system store.
- The config path is derived from the executable location when frozen (PyInstaller), otherwise
  from the script location. An optional `filmlog-client.exe` is built on Windows from the same
  script with PyInstaller (`--onefile --console`); the ZIP download keeps shipping the Python
  script, and no prebuilt EXE is published by the repository yet. ExifTool remains a separate
  prerequisite.

## Consequences

- Private-CA installations work without disabling verification, at the cost of one config entry
  and the CA file.
- The executable starts with the same behavior as the script and stores its config next to itself.
- A Windows EXE must be built on Windows; the repository cannot build it in the Linux CI without a
  Windows runner.

## Alternatives considered

- **Bundle the private root CA in the client** – not portable and would tie one certificate to all
  installations.
- **Use the OS trust store automatically (for example `truststore`)** – extra dependency; still
  requires the CA to be installed in the OS and behaves differently per platform.
- **Disable verification by default (`verify_ssl: false`)** – rejected; removes protection against
  man-in-the-middle attacks.
- **Distribute a prebuilt EXE from CI** – possible later with a Windows runner and release asset,
  but not needed to rename or fix the client, and the build must be maintained.
