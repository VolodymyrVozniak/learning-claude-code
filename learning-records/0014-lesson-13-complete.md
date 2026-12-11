# Lesson 13 complete (2026-12-11)

Learner moved on to lesson 14 (Headless mode) without raising issues on lesson 13. We still don't know whether the worktrees task (with `baseRef: "head"`) worked; ask.

The learner already uses headless mode, so lesson 14 focuses on the traps: a refused tool call exits 0 with `subtype: "success"` (tested), user `defaultMode` leaking into `-p` (tested on this machine, where it's `auto`), `--bare` needing an API key, `-p` skipping the trust dialog, and `--continue` races. It includes a copyable script template. Facts re-verified against v2.1.345 and local test runs (research/04, last section). `--max-turns` works but isn't in `--help`.
