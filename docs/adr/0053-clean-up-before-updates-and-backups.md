# 0053 – setup.sh cleans up before it writes, and never deletes manual backups

- Status: accepted
- Date: 2026-12-27
- Supplements: [0038](0038-install-and-update.md)

## Context

`setup.sh` deleted old backups only after a successful update and never deleted old images.
Archives made before a rollback were never deleted. Failed updates could fill the disk. An
interrupted backup kept its final name: a rollback chose it, deleted `data/` and only then
failed. A full disk could leave `.env` empty.

## Decision

Filmlog adopts "clean up first" of the project standard 1.10 (section 3), with one deviation:

- Before an update, images of Filmlog other than the installed and the new version are deleted
  without a question. Images of other apps are never touched. With less than 500 MB free, the
  update stops before it changes anything.
- Archives get their final name only when they are complete. A rollback checks the archive
  before it deletes data.
- `.env` is replaced by a rename, never emptied and written again.
- **Deviation:** `KEEP_BACKUPS` (5) counts only automatic archives (`pre-update-*`,
  `before-rollback-*`, `*.rolled-back`). Archives made with `./setup.sh backup` or before
  `uninstall` are never deleted: they hold the user's own records.

## Consequences

- Somebody who runs `./setup.sh backup` regularly must delete old archives. The script checks
  the space before each backup and warns when less than 20 % of the disk stays free.
- The archive for the next rollback is always kept; it counts as one of the 5.

## Alternatives considered

- **Count manual backups too (standard):** an update would delete backups that the user made
  on purpose.
