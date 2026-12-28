---
name: doesitarm-inventory
description: Check Mac app inventory for an Apple Silicon migration, Intel-only app cleanup, or macOS upgrade. Applies to MDM app reports, osquery exports, and System Information Applications data.
---

# Does It ARM inventory

## 1. Identify the app source

Confirm the source, Mac cohort, and report grain with the user. Use the versions observed on the Macs. For a purchase, license, or deployment report, ask for the export of apps present on each Mac from the underlying collector. The Does It ARM inventory importer, in the public ThatGuySam/doesitarm repository on GitHub under tools/inventory-import, documents vendor fields, export shapes and mappings that still need tenant verification. On a single Mac, the Applications section of a System Information report includes application versions and architecture.

## 2. Prepare and review locally

Have the admin use the importer outside the assistant context, following its own guide, to produce a review file and a separate local report. The admin should review the projection in a local editor, remove every tuple containing private software or other sensitive values, and save the approved array. Use an already minimized input in a cloud session. Keep raw exports, review files, device IDs, paths, users, and private app values out of assistant attachments, tool output, and prompts.

The public tuples contain only app name, confirmed bundle ID, short version, build, and optional publisher. Keep architecture buckets, device counts, and row references in the admin's local report. The importer labels provisional host counts and row counts. A computer's processor architecture describes the computer. App architecture requires app-level evidence.

## 3. Check and join

When the user and their environment allow remote lookup, the admin can preview the outgoing request bodies in the importer's dry-run mode, then use its lookup mode to obtain a joined report locally. For already minimized app tuples, use the `check_inventory` tool from the approved Does It ARM connection. Each batch has up to 250 data rows, 64 KiB of UTF-8 input, and 96 KiB of serialized arguments. For each `next_offset`, resend the same batch and its `catalog_revision`. Restart from page one if the revision changes. Use an approved local catalog if the task calls for an offline lookup.

Report the status of each observed version and listing links for the approved tuples. Name-only matches and missing version-scoped evidence remain unknown. Keep local Intel and Universal observations visible even when the listing reports a native release. Present any verified native candidate with its version or build, architecture, channel, and minimum macOS where known. Cite the vendor or scoped binary observation and keep rollout compatibility separate. Account for all approved batches or identify the unresolved checks.
