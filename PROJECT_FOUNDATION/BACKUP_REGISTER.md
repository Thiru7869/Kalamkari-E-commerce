# Backup Register

Project: Sri Vijaya Lakshmi Fine Kalamkari Arts  Status: Draft
Owner: [TBD: need a named backup owner; from the store owner; blocks backups and review sign-off (Q-03)]  Last updated: 2026-12-03
Update rule: after every backup or restore test; when the runbook changes.
Related: [`docs/runbook-backup-restore.md`](../docs/runbook-backup-restore.md) · [SUG-003](SUGGESTIONS.md#sug-003) · [PROJECT_TRACKER](PROJECT_TRACKER.md)

The runbook is authoritative for frequency and procedure. **A policy is not a backup.** No backup or restore was performed or verified by this work.

## Register

| Date | Scope | Location | Method | Verified how | Restore tested | By |
|---|---|---|---|---|---|---|

No backups recorded.

[DOCUMENTED] The runbook records a local drill attempt on 2026-11-29 that did not run (client tools missing).

## Policy as it stands

| Item | Value |
|---|---|
| Scope | [DOCUMENTED] The database, including photographs; everything else is rebuilt from the repository |
| Host history | [TBD: need the Neon restore window; from the Neon account owner; blocks judging data-loss exposure (Q-04)] |
| Logical dump frequency | [DOCUMENTED] Monthly, and before any risky migration |
| Storage | [DOCUMENTED] Not the same account as the database; encrypted, access restricted |
| Retention | [TBD: need a retention period (runbook says only to delete old copies); from the store owner; blocks disposal] |
| RPO and RTO | [TBD: need targets; from the store owner; blocks judging whether the policy is enough] |
| Verification | [DOCUMENTED] Row counts and content fingerprints after restore; a drill once before launch and after any plan change |
| Alerting | [TBD: need a person to alert; from the store owner; blocks incident response (Q-03)] |
| Secrets and host variables | [TBD: need a storage place and owner; from the store owner; blocks rebuilding the environment] |

Proposed targets are in [SUG-003](SUGGESTIONS.md#sug-003).

## Restore procedure

Follow the runbook: section 1 (host history, preferably to a new branch), sections 3 and 4 (restore a dump to a scratch database and compare), then "After any restore". Record the event in the register above.

[TBD: need a way to stop writes during a restore (no maintenance switch was found by inspection); from operations; blocks restoring in place safely]
