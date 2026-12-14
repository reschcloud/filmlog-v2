# ADR-0047: Windows client EXE with bundled ExifTool

- Status: accepted
- Date: 2026-12-14

## Context

The Filmlog client is a Python script that needs Python, `requests` and ExifTool. Windows users should be
able to download and run one file without installing anything. ADR-0046 kept the Windows EXE optional and
published only the source ZIP; this decision makes the Windows EXE a release artifact.

## Decision

- The release workflow builds `filmlog-client-windows-x86_64.exe` on `windows-latest` with PyInstaller,
  pinned to ExifTool 13.68 from the official Windows package. Both `exiftool.exe` and `exiftool_files/`
  are embedded in the one-file executable and unpacked to PyInstaller's temporary `_MEIPASS` directory.
- The client finds a bundled `exiftool.exe` in `_MEIPASS`, next to its executable, or on `PATH` (in that
  order after an explicit `EXIFTOOL_PATH`). The config file stays next to the executable.
- The built EXE is uploaded as a workflow artifact, baked into the container image under
  `client/bin/`, and attached to the GitHub release. `GET /client/download/windows` serves it from the
  app; the Python ZIP at `/client/download` remains the fallback. If the binary is absent (local
  development image), that endpoint returns 404.
- The EXE is built only for Windows x86_64 for now; macOS and Linux standalone binaries are deferred.

## Consequences

- Windows users only need the EXE; no Python, pip or ExifTool installation.
- The image build depends on the Windows build job, so a failing Windows build blocks the release.
- The EXE is unsigned; Windows SmartScreen may warn until code signing is added.
- ExifTool and its Perl runtime are third-party code in the release artifact; the packaged license files
  are embedded and `THIRD_PARTY_NOTICES.md` documents the version and license.

## Alternatives considered

- **Require Python/ExifTool on Windows** – rejected; the goal is a single file with no installation.
- **Require a separate ExifTool download next to the EXE** – rejected for now; a complete bundle is more
  convenient and the official Windows package is self-contained.
- **Build macOS/Linux binaries in the same step** – deferred to keep the first release focused on Windows.
- **Distribute only via GitHub release, not through the app** – rejected; the app already offers a
  login-protected client download, so the EXE is served there too.
