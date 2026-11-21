# 01 — Configuration, Memory, Settings, Permissions, Output Styles

Research notes from the official Claude Code docs only (fetched 2026-11-21; latest changelog entry = v2.1.330, Nov 20 2026).
Docs root: https://code.claude.com/docs/en/ — index at https://code.claude.com/docs/llms.txt. Each page is available as raw markdown by appending `.md`.
Old URLs (`docs.anthropic.com/en/docs/claude-code/<page>`) 301-redirect to `code.claude.com/docs/en/<page>` (verified for `/memory`).

Version caveat: the docs cite many features with "requires v2.1.xxx". Several behaviors below changed recently; version notes are kept inline.

---

## 1. Memory: CLAUDE.md, AGENTS.md, auto memory

### 1.1 Two memory systems
| | CLAUDE.md files | Auto memory |
|-|-|-|
| Who writes it | You | Claude |
| Contains | Instructions and rules | Learnings and patterns |
| Scope | Project, user, or org | Per repository, shared across worktrees |
| Loaded into | Every session | Sessions with auto memory on: first 200 lines or 25KB of `MEMORY.md` |

- Both are **context, not enforced configuration**. To block an action no matter what, use a PreToolUse hook or permissions. (https://code.claude.com/docs/en/memory)
- CLAUDE.md content is **delivered as a user message after the system prompt, not as part of the system prompt**. For system-prompt-level instructions use `--append-system-prompt`. (memory → "Claude isn't following my CLAUDE.md")

### 1.2 CLAUDE.md locations (load order = broadest → most specific)
| Scope | Location | Shared with |
|-|-|-|
| Managed policy | macOS `/Library/Application Support/ClaudeCode/CLAUDE.md`; Linux/WSL `/etc/claude-code/CLAUDE.md`; Windows `C:\Program Files\ClaudeCode\CLAUDE.md` | All users in org |
| User | `~/.claude/CLAUDE.md` | Only you, all projects |
| Project | `./CLAUDE.md` **or** `./.claude/CLAUDE.md` | Team via VCS |
| Local | `./CLAUDE.local.md` (add to `.gitignore`) | Only you, this project |

- A project instruction therefore appears in context **after** a user instruction.
- Managed CLAUDE.md **cannot** be excluded with `claudeMdExcludes`. Managed content can also be inlined with the `claudeMd` key in managed settings (`{"claudeMd": "Always run \`make lint\` before committing.\nNever push directly to main."}`); `claudeMd` in user/project/local settings has no effect.
- Recommended split: settings (`permissions.deny`, `sandbox.enabled`, `env`, `forceLoginMethod`) for **technical enforcement**; managed CLAUDE.md for **behavioral guidance**.
Source: https://code.claude.com/docs/en/memory#choose-where-to-put-claude-md-files

### 1.3 How CLAUDE.md files load (timing)
- **At launch**: `CLAUDE.md` and `CLAUDE.local.md` in the cwd **and every ancestor directory** (walks up). Run in `foo/bar/` → loads `foo/bar/CLAUDE.md`, `foo/CLAUDE.md`, plus any `CLAUDE.local.md` beside them.
- Files are **concatenated, not overriding**. Ordered from filesystem root down to cwd (closer = read last). Within a directory, `CLAUDE.local.md` is appended after `CLAUDE.md`.
- **On demand (lazy)**: CLAUDE.md / CLAUDE.local.md in **subdirectories below cwd** load once Claude **reads, writes, or edits** a file in that subdirectory (including a Bash `cat`/`head` that "counts as a read"). They do NOT show under "Memory files" in `/context`; a `Loaded <path>` line appears in the terminal when they load.
  - Changelog: Write/Edit triggering lazy load was a later fix ("previously only Read loaded them").
- On-demand files (subdir CLAUDE.md, subdir `.claude/rules/`, path-scoped rules) have a **per-file size limit**: 40,000 chars (200K context window); 200,000 chars on Opus 4.6/Sonnet 4.6 and 150,000 chars on later models (1M window). Over the limit, Claude gets only the start plus a note to Read the rest. (Before v2.1.309 no limit applied.)
- Launch-time CLAUDE.md files are loaded whole up to **4 MiB**; a file over 4 MiB is skipped entirely. Target **<200 lines** per file for adherence; a warning appears at startup / `/status` when files exceed recommended length or a combined limit.
- Block-level HTML comments `<!-- ... -->` are **stripped** before injection (kept inside code blocks).
- **After `/compact`**: project-root CLAUDE.md is re-read from disk and re-injected; nested CLAUDE.md and `paths:` rules reload on demand.
- `--add-dir` dirs: CLAUDE.md NOT loaded by default. Set `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1` to load their `CLAUDE.md`, `.claude/CLAUDE.md`, `CLAUDE.local.md`, and `.claude/rules/*.md` (except rules with `paths`).
- Monorepos: `claudeMdExcludes` (glob vs absolute paths, arrays merge across layers, any settings layer):
  ```json
  { "claudeMdExcludes": ["**/monorepo/CLAUDE.md", "/home/user/monorepo/other-team/.claude/rules/**"] }
  ```
Source: https://code.claude.com/docs/en/memory#how-claude-md-files-load

### 1.4 `@` imports
- Syntax `@path/to/import` anywhere in CLAUDE.md. Relative paths resolve **relative to the importing file**, not cwd. Absolute and `~` paths allowed.
- Recursive, **max depth four hops**.
- Spaces: escape with backslash (`@Design\ Docs/api-conventions.md`); quoted paths are not imported.
- Not parsed inside code spans / fenced code blocks — use backticks to mention a path literally.
- Imports **do not reduce context cost** (imported files load with the importer).
- External imports (resolving outside the working directory) in project memory trigger a **one-time approval dialog**; declining disables them permanently for that project. User-scope files (`~/.claude/CLAUDE.md`, `~/.claude/rules/`) import without a dialog (except Cowork).
- Example from docs:
  ```text
  See @README for project overview and @package.json for available npm commands for this project.

  # Additional Instructions
  - git workflow @docs/git-instructions.md
  ```
- Share personal instructions across worktrees: `- @~/.claude/my-project-instructions.md` (a gitignored CLAUDE.local.md only exists in one worktree).
Source: https://code.claude.com/docs/en/memory#import-additional-files

### 1.5 AGENTS.md support (native since v2.1.277)
Default behavior ("Project instructions" = `claude-md-or-agents-md`):
| Repo has | Claude reads |
|-|-|
| `AGENTS.md`, no `CLAUDE.md`/`CLAUDE.local.md` in cwd or above | `AGENTS.md` |
| `AGENTS.md` + a `CLAUDE.md` or `CLAUDE.local.md` in cwd or above | CLAUDE.md files only |
| CLAUDE.md that imports `@AGENTS.md` | CLAUDE.md with AGENTS.md included |

- What counts as "has CLAUDE.md": `CLAUDE.md`, `.claude/CLAUDE.md`, `CLAUDE.local.md` in cwd/ancestors. Does NOT count: `~/.claude/CLAUDE.md`, managed CLAUDE.md, `.claude/rules/` (these load alongside AGENTS.md).
- Gotcha: adding a `CLAUDE.local.md` stops AGENTS.md from loading.
- Loaded at start: every `AGENTS.md` and `.claude/AGENTS.md` in cwd and ancestors (message: `no CLAUDE.md found; AGENTS.md loaded: ...`). Subdirectory AGENTS.md loads when Claude opens a file there with **Read** (and that subdir has no CLAUDE.md files).
- **Not read**: `AGENTS.local.md`, `AGENTS.override.md`, anything under `.agents/`.
- Change via `/config` → **Project instructions**: `claude-md-or-agents-md` (default) | `claude-md-and-agents-md` | `claude-md` | `managed-only`. Or in settings (user, `--settings`, managed only; ignored in project/local):
  ```json
  { "pluginConfigs": { "cc-plugin-agents-md@builtin": { "options": { "instructionFiles": "claude-md-and-agents-md" } } } }
  ```
  (Plugin ID was `agents-md@builtin` before v2.1.285.)
- Differences vs CLAUDE.md: `InstructionsLoaded` hooks don't fire for directly-read AGENTS.md; not loaded from `--add-dir`; external imports load only if already approved.
- Portable pattern: CLAUDE.md containing `@AGENTS.md` plus Claude-specific lines below; or `ln -s AGENTS.md CLAUDE.md` (avoid on Windows).
- `/init` migrates `.cursor/rules/`, `.cursorrules`, `.github/copilot-instructions.md` (and with `CLAUDE_CODE_NEW_INIT=1`: AGENTS.md, `.devin/rules/`, `.windsurf/rules/`, `.windsurfrules`, `.clinerules`). `/import` brings another agent's config in.
Source: https://code.claude.com/docs/en/memory#agents-md

### 1.6 Auto memory
- On by default in local sessions. Toggle in `/memory` (writes `autoMemoryEnabled` to `~/.claude/settings.json`), per-project `{"autoMemoryEnabled": false}`, or env `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`.
- Storage: `~/.claude/projects/<project>/memory/` — `<project>` derived from the git repo, so all worktrees/subdirs share one. Relocate with `autoMemoryDirectory` (absolute or `~/`).
- Layout: `MEMORY.md` (index, one line per memory, loaded at start: **first 200 lines or 25KB**) + topic files (read on demand). Memory frontmatter `type`: `user` | `feedback` | `project` | `reference`; Claude Code adds a `modified` ISO timestamp.
- Machine-local; not shared across machines. Excluded from the `cleanupPeriodDays` sweep.
- Not loaded into subagents (except forks). Subagents can have their own via `memory:` frontmatter → `.claude/agent-memory/` or `~/.claude/agent-memory/`.
- "Remember X" requests go to **auto memory**; to put it in CLAUDE.md, say "add this to CLAUDE.md" or edit via `/memory`.
Source: https://code.claude.com/docs/en/memory#auto-memory

### 1.7 `/memory`, `/init`, `#`
- `/memory`: lists CLAUDE.md, CLAUDE.local.md and other memory locations (user + project, including not-yet-existing ones — selecting creates it), toggles auto memory, opens the auto memory folder. (https://code.claude.com/docs/en/memory#view-and-edit-with-%2Fmemory ; https://code.claude.com/docs/en/commands)
- `/init`: generates starter CLAUDE.md; suggests improvements if one exists. `CLAUDE_CODE_NEW_INIT=1` → interactive multi-phase flow (CLAUDE.md, skills, hooks).
- `/context all` → "Memory files" list to verify what loaded. `/doctor prompt-audit` (v2.1.283+) audits CLAUDE.md/AGENTS.md/rules/skills/agents/output styles for stale or conflicting content.
- **`#` shortcut: REMOVED.** Changelog v2.0.70: "Removed # shortcut for quick memory entry (tell Claude to edit your CLAUDE.md instead)". The current Quick commands table lists only `/`, `!`, `@`. (https://code.claude.com/docs/en/changelog ; https://code.claude.com/docs/en/interactive-mode)
- Debug: `InstructionsLoaded` hook logs which CLAUDE.md/rules load, when, and why.

---

## 2. `.claude/rules/` (modular + path-scoped rules)

- Added in v2.0.64 (changelog). Location: project `.claude/rules/` (all `.md` discovered **recursively**, subfolders OK) and user `~/.claude/rules/`.
- **Load timing**:
  - Rules **without** `paths` → loaded at launch, same priority as `.claude/CLAUDE.md`.
  - Rules **with** `paths` → loaded when Claude uses Read, Write, or Edit on a matching file (or a Bash read like `cat`/`head` on a single file). Symlinked paths match.
  - Rules in a subdirectory's nested `.claude/rules/` load on demand.
- **Frontmatter**: `paths` is the **only** field read; others ignored silently; frontmatter stripped before injection. Accepts YAML list or comma-separated string. Unparseable YAML → rule loads as if it had no `paths` (see `claude --debug`).
  ```markdown
  ---
  paths:
    - "src/api/**/*.ts"
  ---

  # API Development Rules

  - All API endpoints must include input validation
  - Use the standard error response format
  - Include OpenAPI documentation comments
  ```
  Multi-pattern + brace expansion: `"src/**/*.{ts,tsx}"`, `"lib/**/*.ts"`, `"tests/**/*.test.ts"`. Budget: 1,000 expanded patterns / 4 MiB per rule.
- Glob base directory: project rules → the directory containing the rule's `.claude` folder; user rules → session's primary working directory.
  | Pattern | Matches |
  |-|-|
  | `**/*.ts` | .ts anywhere under base |
  | `src/**/*` | all under `src/` |
  | `*.md` | .md anywhere under base |
  | `/*.md` | .md directly in base only |
  | `src/components/*.tsx` | .tsx directly in that dir |
- **User-level rules** (`~/.claude/rules/`) load **before** project rules; neither overrides — conflicts are resolved arbitrarily.
- Symlinks supported (`ln -s ~/shared-claude-rules .claude/rules/shared`); targets outside cwd are treated as external imports (approval dialog; then only non-`paths` rules load). Network-path symlinks are not followed.
- Skipped if `project` is excluded from `--setting-sources` (fixed in v2.1.211 for on-demand rules).
- Rules are guidance, not enforcement (use hooks/permissions).
Source: https://code.claude.com/docs/en/memory#organize-rules-with-claude/rules/ ; https://code.claude.com/docs/en/claude-directory

---

## 3. Settings (settings.json)

### 3.1 Files & scope
| Scope | File | Affects |
|-|-|-|
| User | `~/.claude/settings.json` | You, every project |
| Shared project | `.claude/settings.json` | Everyone in the repo (commit it) |
| Project local | `.claude/settings.local.json` | You, this project; Claude Code adds `**/.claude/settings.local.json` to your **global git excludes** the first time it writes it |
| Managed | `managed-settings.json` + other managed sources | Org-wide |

- Fifth file `~/.claude.json`: account, MCP servers (user/local scope), per-project trust, "global config" keys written by `/config`. Not meant for hand-editing.
- Managed file paths: macOS `/Library/Application Support/ClaudeCode/managed-settings.json`; Linux/WSL `/etc/claude-code/managed-settings.json`; Windows `C:\Program Files\ClaudeCode\managed-settings.json` (legacy `C:\ProgramData\...` no longer read). Plus optional `managed-settings.d/*.json` drop-ins (merged alphabetically after `managed-settings.json`), MDM (macOS `com.anthropic.claudecode` domain; Windows `HKLM\SOFTWARE\Policies\ClaudeCode` `Settings`), HKCU, and server-managed settings from claude.ai console. Within managed tier: remote > MDM/HKLM > files > HKCU. (https://code.claude.com/docs/en/managed-settings)
- `settings.local.json` lives at the **git repo root** (v2.1.211+), even if started in a subdir; shared `.claude/settings.json` is read from the **primary working directory** (no parent fallback for hooks/settings keys).
- Strict JSON (no comments/trailing commas). Add `"$schema": "https://json.schemastore.org/claude-code-settings.json"` for editor autocomplete.
- Edits are hot-reloaded (permissions, hooks, apiKeyHelper...). Exceptions read once at start: `model`, `effortLevel`, `modelSettings` (use `/model`, `/effort`).
- `/config` writes most options to `~/.claude/settings.json`, **Output style to `.claude/settings.local.json`**, global config keys to `~/.claude.json`. `/config key=value` sets directly.
- Verify: `/status` → "Setting sources"; `claude doctor` lists rejected entries. Broken file → "Settings Error" dialog; bad individual entries → "Settings Warning" (skipped).
- `/update-config` bundled skill: describe a change and Claude edits the right settings.json. (https://code.claude.com/docs/en/commands)
Source: https://code.claude.com/docs/en/settings

### 3.2 Precedence (highest first)
1. **Managed** (cannot be overridden by anything, incl. `--settings`)
2. **Command line** `--settings <file-or-json>` (session only)
3. **Project local** `.claude/settings.local.json`
4. **Shared project** `.claude/settings.json`
5. **User** `~/.claude/settings.json`

- Other flags (`--model`, `--permission-mode`) and env vars are **not levels**; each key's reference entry says which wins (e.g. `--model` > `ANTHROPIC_MODEL` > `model` key).
- **Arrays merge** across scopes (e.g. `permissions.allow`, `claudeMdExcludes`, sandbox filesystem lists); exceptions: `fallbackModel`, `modelPicker`, managed `availableModels`, `modelSettings`.
- Exceptions to managed precedence (restrictive value wins from lower scope): `disableClaudeAiConnectors`, `enableArtifact:false`, `isolatePeerMachines`, `permissions.blockReadsOutsideWorkingDirectories`, `permissions.blockWritesOutsideWorkingDirectories`, `permissions.denyInsteadOfPrompting`, `autoMode.classifyAllShell`, `remoteControlAtStartup`, `crossSessionInbound`, `useAutoModeDuringPlan`, `syncClaudeAiSkills/Plugins`, `maxEffortLevel`.
- Keys that never apply from repo files: scope `User`, `User or managed`, `User, local, or managed`, `Managed`, `Global config` in the settings index. `permissions.defaultMode` values `auto` and `bypassPermissions` are ignored in project/local files (since v2.1.257 for bypass).
- **Trust-gated** in `.claude/settings.json`: `permissions.allow`, `permissions.additionalDirectories`, `extraKnownMarketplaces`, most `env` → apply only after the workspace trust dialog. `deny`/`ask` apply immediately.
- Example one-session override: `claude --settings '{"model": "claude-opus-5-5"}'`.
Source: https://code.claude.com/docs/en/settings#settings-precedence

### 3.3 Key fields (from https://code.claude.com/docs/en/settings-reference)
- **`permissions`** object: `allow`, `ask`, `deny`, `additionalDirectories`, `blockReadsOutsideWorkingDirectories`, `blockWritesOutsideWorkingDirectories`, `defaultMode`, `denyInsteadOfPrompting`, `disableBypassPermissionsMode`, `disableAutoMode`.
  ```json
  {
    "permissions": {
      "allow": ["Bash(npm run *)"],
      "ask": ["Bash(git push *)"],
      "deny": ["Read(./.env)"],
      "defaultMode": "acceptEdits"
    }
  }
  ```
  - `deny` replaces deprecated **`ignorePatterns`**. `.claudeignore` has **no effect** — move entries to `Read` deny rules (permissions page).
  - `additionalDirectories`: `{"permissions": {"additionalDirectories": ["../docs/"]}}` — file access only; loads no `.claude/` config (unlike `--add-dir`, which loads skills/commands/agents).
  - `defaultMode`: `default` (alias `manual`), `acceptEdits`, `plan`, `auto`, `dontAsk`, `bypassPermissions`.
  - `disableBypassPermissionsMode: "disable"`, `disableAutoMode: "disable"`.
- **`env`**: `{"env": {"DISABLE_AUTO_COMPACT": "1", "ANTHROPIC_BASE_URL": "https://proxy.example.com"}}`. Overrides shell exports. Project/local can't set certain vars (`CLAUDE_CONFIG_DIR`, `HOME`, `TMPDIR`, telemetry exporters, OAuth tokens...).
- **`model`**: `{"model": "claude-sonnet-5"}` (alias or full ID). Overrides: `--model` > `ANTHROPIC_MODEL` > key; key > `ANTHROPIC_DEFAULT_MODEL`. Locks: `availableModels`, `deniedModels`.
- **`statusLine`**: `{"type":"command","command":"...","padding":2}` plus optional `refreshInterval` (s, min 1), `hideVimModeIndicator`. Script gets JSON on stdin (e.g. `.model.display_name`, `.context_window.used_percentage`).
- **`hooks`**: object keyed by event → `[{ "matcher", "hooks": [{ "type": "command"|"prompt"|"agent"|"http"|"mcp_tool", ... }] }]`. Merge across files; managed hooks can't be removed. Related: `disableAllHooks`, `allowManagedHooksOnly`, `allowedHttpHookUrls`.
  ```json
  { "hooks": { "PreToolUse": [ { "matcher": "Bash", "hooks": [ { "type": "command", "command": "~/.claude/hooks/check-bash.sh" } ] } ] } }
  ```
- **`outputStyle`**: name string (case-sensitive).
- **`attribution`**: `{commit, pr, sessionUrl}` or `false`. **`includeCoAuthoredBy` deprecated since v2.0.62.** `includeGitInstructions: false` drops built-in git instructions + git status snapshot.
- **`apiKeyHelper`**: shell command whose output becomes `X-Api-Key` and `Authorization: Bearer`; cached 5 min (`CLAUDE_CODE_API_KEY_HELPER_TTL_MS`).
- **`cleanupPeriodDays`**: default 30, min 1 (`0` fails validation).
- **Memory keys**: `autoMemoryEnabled`, `autoMemoryDirectory`, `claudeMd` (managed only), `claudeMdExcludes`, `plansDirectory`, `autoCompactEnabled`, `autoCompactWindow`.
- **Sandbox**: `sandbox.enabled`, `autoAllowBashIfSandboxed`, `excludedCommands`, `allowUnsandboxedCommands`, `failIfUnavailable`, `filesystem.{allowWrite,denyWrite,denyRead,allowRead}`, `network.{allowedDomains,deniedDomains,strictAllowlist,allowManagedDomainsOnly,allowUnixSockets,...}`, `credentials`.
- **MCP**: `enableAllProjectMcpServers`, `enabledMcpjsonServers`, `disabledMcpjsonServers`, `allowedMcpServers`, `deniedMcpServers`, `allowManagedMcpServersOnly`.
- **Plugins**: `enabledPlugins`, `extraKnownMarketplaces`.
- Other deprecated keys noted in the index: `disableArtifact` (→ `enableArtifact`), `keybindingFlavor` (no effect since v2.1.261), voice boolean (→ `voice` object since v2.1.92). `/vim` command removed v2.1.92.

---

## 4. Permissions, permission modes, sandboxing, security

### 4.1 Rule evaluation
- Format `Tool` or `Tool(specifier)`. Evaluated **deny → ask → allow**; first match wins; specificity doesn't matter. An allow can't carve an exception out of a deny.
- Bare tool name in deny (e.g. `Bash`, `Bash(*)`) **removes the tool from Claude's context**; scoped rules block matching calls only.
- Deny at any scope beats allow at any other scope; managed deny can't be overridden by `--allowedTools`.
- Rules are enforced by Claude Code, not the model. Manage interactively with `/permissions` (shows source file per rule).
- "Yes, and don't ask again" saves to `.claude/settings.local.json` at the git root (Bash: per repo+command; WebFetch: per domain; file edits: session only).
Source: https://code.claude.com/docs/en/permissions#manage-permissions

### 4.2 Rule syntax cheat-sheet
- **Bash**: `Bash(npm run build)` exact; `Bash(npm run *)` prefix (also matches bare `npm run`); `Bash(ls *)` ≠ `Bash(ls*)` (latter matches `lsof`). Legacy `:*` suffix = trailing ` *` (`Bash(npm run test:*)` ≡ `Bash(npm run test *)`), only recognized at end. Put `*` after the subcommand (`Bash(git log *)` not `Bash(git *)`); startup warns about `Bash(git * main)`-style allows.
  - Shell-operator aware: `&&`, `||`, `;`, `|`, `|&`, `&`, newlines — every subcommand must be allowed. Deny/ask apply to any subcommand, incl. subshells/`$()`.
  - Stripped wrappers: `timeout`, `time`, `nice`, `nohup`, `stdbuf`, `command`, `builtin`, `noglob`, bare `xargs`, safe env-var prefixes. NOT `npx`, `docker exec`, `direnv exec`, `devbox run`, `mise exec`.
  - Not a security boundary: `Bash(curl *)` doesn't stop `/usr/bin/curl` or `sh -c 'curl ...'` — use sandbox or hooks.
  - Built-in read-only commands run without prompts in every mode (`ls`, `cat`, `echo`, `pwd`, `head`, `tail`, `grep`, `find`, `wc`, `which`, `diff`, `stat`, `du`, `cd`, read-only `git`); not configurable; add ask/deny to gate them.
- **Read / Edit**: gitignore syntax. `//abs/path`, `~/home/path`, `/path` = relative to the **settings source** (project settings → primary working dir; user settings → `~/.claude/`!), `path` or `./path` = relative to cwd. `Edit` covers all editing tools. `Read` deny also blocks Edit/Write on that path, Grep/Glob best-effort, `@file` mentions. `Write(...)`, `Glob(...)`, `Grep(...)` path rules **don't match** — use Edit/Read.
  ```json
  { "permissions": { "deny": ["Read(./.env)", "Read(./.env.*)", "Read(./secrets/**)", "Read(./config/credentials.json)", "Bash(curl *)"] } }
  ```
- **WebFetch**: `WebFetch(domain:example.com)` (exact host), `WebFetch(domain:*.example.com)` (subdomains, not apex), `WebFetch(domain:*)` (all; also widens sandbox), bare `WebFetch` (all; doesn't touch sandbox allowlist).
- **MCP**: `mcp__puppeteer` or `mcp__puppeteer__*` (whole server), `mcp__puppeteer__puppeteer_navigate` (one tool). Allow globs only after a literal `mcp__<server>__` prefix; `"mcp__*"` works in deny/ask only. `mcp__` rules with parentheses are skipped in settings files.
- **Agent**: `Agent(Explore)`, `Agent(Plan)`, `Agent(my-custom-agent)`.
- **Parameter match** (deny/ask only): `Agent(model:opus)`, `Agent(isolation:worktree)`, `Bash(run_in_background:true)`, `Bash(dangerouslyDisableSandbox:true)`.
- **Tool-name globs** (deny/ask): `"*"`, `"mcp__*"`.
- **Cd**: rules for the `/cd` command (`Cd(~/code/**)`); any allow rule switches to allowlist mode.
- **PowerShell**: same shape as Bash, alias-aware, case-insensitive.
Source: https://code.claude.com/docs/en/permissions#permission-rule-syntax

### 4.3 Permission modes — all six exist (confirmed)
| Mode | Runs without asking | Best for |
|-|-|-|
| `default` (UI "Manual"; alias `manual`) | Reads in working dirs, actions needing no approval | Sensitive work |
| `acceptEdits` | + file edits and `mkdir`, `touch`, `rm`, `rmdir`, `mv`, `cp`, `sed` in working dirs | Iterating with review via git diff |
| `plan` | Reads (+ classifier-approved commands when auto available) | Explore before changing |
| `auto` | Everything, with background classifier | Long tasks |
| `dontAsk` | Reads + pre-approved tools; everything else auto-denied | Locked-down CI |
| `bypassPermissions` | Everything (except "actions no mode auto-approves") | Isolated containers/VMs only |

- **Starting mode precedence**: `--permission-mode` / `--dangerously-skip-permissions` → `permissions.defaultMode` → built-in default. **Built-in default is now `auto`** for interactive terminal and VS Code sessions (v2.1.283+, all plans/providers when auto is available); `claude -p` and Agent SDK default to `default` (Manual), where calls needing approval are denied unless allowed (v2.1.302+).
- **Cycling**: `Shift+Tab` → from auto: `default` → `acceptEdits` → `plan` (→ `bypassPermissions` if enabled → `auto`). `dontAsk` never in the cycle. Status bar: `⏸ manual mode on`, `⏵⏵ accept edits on`, `⏸ plan mode on`, `⏵⏵ auto mode on`, `⏵⏵ don't ask on`, `⏵⏵ bypass permissions on`. `/plan` prefix enters plan mode for one prompt; `Ctrl+G` edits the plan.
- Deny rules apply in **every** mode incl. bypass; allow rules have no effect in bypass. Explicit ask rules always prompt (dontAsk → deny).
- **Never auto-approved** (any mode): ask-rule matches, `AskUserQuestion`/`requiresUserInteraction` MCP tools, critical-path `rm`/`rmdir` (e.g. `rm -rf /`, `rm -rf ~`), cross-session messaging safeguards, reads/writes outside working dirs while the block keys are on.
- **auto**: requires supported model (Anthropic API: Opus 4.6+, Sonnet 4.6+, Haiku 5.5, Fable; Bedrock/Vertex/Foundry: Sonnet 5+, Opus 4.7+, Haiku 5.5, Fable). Classifier blocks by default: `curl | bash`, data exfiltration, prod deploys/migrations, force push, `git reset --hard`, IAM grants, `terraform destroy`, etc. Configure with `autoMode` settings (user/managed). `auto`/`bypassPermissions` as `defaultMode` ignored in project/local files.
- **bypassPermissions**: `--dangerously-skip-permissions` equivalent; refused as root/sudo on Linux/macOS (unless in recognized sandbox); first-run dialog sets `skipDangerousModePermissionPrompt: true` in user settings; can't be entered mid-session unless enabled at launch (`--allow-dangerously-skip-permissions` adds it to the cycle). Block org-wide with `permissions.disableBypassPermissionsMode: "disable"`. Cloud sessions ignore `bypassPermissions`/`dontAsk` from settings files.
- **Protected paths** (writes): prompted in default/acceptEdits, classifier in auto, denied in dontAsk, allowed in bypass. Dirs: `.git`, `.config/git`, `.vscode`, `.idea`, `.husky`, `.cargo`, `.devcontainer`, `.yarn`, `.mvn`, `.claude` (except worktrees, plans, auto-memory markdown, agent-memory). Files: shell rc files, `.gitconfig`, `.npmrc`, `.mcp.json`, `.claude.json`, etc. `permissions.allow` rules can't pre-approve them.
Source: https://code.claude.com/docs/en/permission-modes ; https://code.claude.com/docs/en/permissions#permission-modes

### 4.4 Working directories & trust
- Access defaults to the launch dir. Extend with `--add-dir`, `/add-dir`, or `permissions.additionalDirectories`. `/cd <path>` moves the session (loads new dir's CLAUDE.md/settings/hooks/MCP/skills).
- `--add-dir` loads skills (live reload), commands, agents, and only `enabledPlugins`/`extraKnownMarketplaces` from settings; CLAUDE.md only with the env var above. `additionalDirectories` in settings loads none.
- Output styles are discovered from cwd **and parents**, `~/.claude/`, managed. Hooks/settings keys load from cwd's `.claude/` only.
- Workspace trust dialog gates project `allow` rules and `additionalDirectories`; keyed on git repo root. **Hooks, `env`, `apiKeyHelper` in repo settings run even if you trusted only a parent folder or in `claude -p`.** For untrusted repos with `-p`: `--setting-sources user`, `--bare`, or `--settings '{"disableAllHooks": true}'`.
Source: https://code.claude.com/docs/en/permissions#working-directories

### 4.5 Sandboxing (Bash tool)
- OS-enforced boundary around Bash, PowerShell, Monitor commands **and child processes**. macOS: Seatbelt; Linux/WSL2: `bubblewrap` + `socat`; native Windows: unsandboxed. Built on open-source `@anthropic-ai/sandbox-runtime`. **Off by default** — enable with `/sandbox` or `"sandbox": {"enabled": true}`.
- Defaults: writes = cwd + per-user temp + added dirs (protected paths write-denied); reads = most of the machine (incl. `~/.ssh`!); network = via local proxy, allowed domains start **empty**.
- Outside the sandbox: Read/Edit/Write/WebFetch/WebSearch (use permission rules), hooks, MCP servers, statusLine, `apiKeyHelper`, mods, `!` shell-mode commands, `excludedCommands`, unsandboxed retries.
- Modes: **auto-allow** (sandboxed commands run without prompt; `autoAllowBashIfSandboxed`) vs **regular permissions**. Unsandboxed retry via `dangerouslyDisableSandbox`; disable with `"allowUnsandboxedCommands": false` ("strict sandbox mode") + `failIfUnavailable`.
  ```json
  { "sandbox": { "enabled": true, "filesystem": { "allowWrite": ["~/.kube", "/tmp/build"] } } }
  { "sandbox": { "enabled": true, "filesystem": { "denyRead": ["~/"], "allowRead": ["."] } } }
  ```
- Sandbox paths use normal conventions (`/tmp/x` absolute, `~/x` home) — **different** from permission rules' `//` and `/`.
- `WebFetch(domain:...)` allow rules are merged into the sandbox network allowlist.
- Limitations: no TLS inspection by default (domain fronting risk with broad domains like `github.com`), `allowUnixSockets` (e.g. docker.sock) can escape, `enableWeakerNestedSandbox` weakens Linux isolation, `allowAppleEvents` removes isolation.
Source: https://code.claude.com/docs/en/sandboxing

### 4.6 Security notes
- Manual mode starts read-only; working-dir boundary is a permission prompt, not OS enforcement (approved Bash can write anywhere). Prompt-injection protections: permission system, network command approval, WebFetch summarization by separate model call, workspace trust dialog, `.mcp.json` server approval, command-injection detection, fail-closed matching. Credentials: macOS Keychain; Linux file mode `0600`.
- Transcripts in `~/.claude/projects/` are **plaintext**; deny reads of secrets and lower `cleanupPeriodDays`.
- Best practice: run whole process in sandbox runtime / dev container for isolation; audit with `/permissions`; enforce org policy via managed settings.
Source: https://code.claude.com/docs/en/security ; https://code.claude.com/docs/en/claude-directory#plaintext-storage

---

## 5. Output styles

- An output style = instructions setting Claude's **role, tone, response format** for the whole session. Not enforced (use hooks for guarantees).
- **Built-ins**: `Default` (no style — standard SWE system prompt), `Proactive` (starts work, makes assumptions, no auto plan mode; doesn't change permission mode), `Concise` (v2.1.237+; leads with result, no preamble/recap), `Explanatory` (adds `★ Insight` blocks), `Learning` (Insights + leaves `TODO(human)` pieces for you, then waits).
- **Switch**: `/output-style <style>` (v2.1.269+, case-insensitive), `/config` → Output style, VS Code `/` menu, or `"outputStyle": "Explanatory"` in settings (**case-sensitive**; mismatch → Default). Menus save to `.claude/settings.local.json`. Mid-session switches apply from the next message (v2.1.251+; earlier required `/clear`/new session).
- **Custom file locations**: user `~/.claude/output-styles/`, project `.claude/output-styles/` (loaded from every `.claude/output-styles/` between cwd and repo root; closest wins), managed `.claude/output-styles` inside the managed settings dir; plugins `output-styles/`. Filename = style name unless `name` set. Project style overrides same-name user style. **Read at startup in the terminal — restart after creating/editing.**
- **Frontmatter** (all optional; unknown fields ignored):
  | Field | Meaning |
  |-|-|
  | `name` | Display name (default: filename) |
  | `description` | Shown in picker |
  | `keep-coding-instructions` | `true` keeps Claude Code's built-in SWE-instructions section; default `false` |
  | `force-for-plugin` | Plugin styles only; auto-apply when plugin enabled, overrides user `outputStyle` |
  ```markdown
  ---
  name: Diagrams first
  description: Lead every explanation with a diagram
  keep-coding-instructions: true
  ---

  When explaining code, architecture, or data flow, start with a Mermaid diagram showing the structure, then explain in prose.
  ```
- **How it changes the system prompt**: style instructions are sent with every request; on the full system prompt, custom styles **remove** Claude Code's built-in software-engineering section (scope changes, comments, verification) unless `keep-coding-instructions: true`. The shorter system prompt lacks that section anyway (force full prompt with `CLAUDE_CODE_SIMPLE_SYSTEM_PROMPT=0`). Applies to the main conversation and forks, **not** other subagents.
- **History**: released v1.0.81 (Explanatory, Learning); **deprecated** v2.0.30 ("use --system-prompt-file, --system-prompt, --append-system-prompt, CLAUDE.md, or plugins instead"); **un-deprecated** v2.0.32; `/output-style` command deprecated in v2.1.73 ("use /config... fixed at session start"); `/output-style [name]` re-added in v2.1.269. (https://code.claude.com/docs/en/changelog)
- vs other features: CLAUDE.md = what to know; skill = task-specific; hook = guaranteed; subagent = separate context; `--append-system-prompt` = append without removing.
Source: https://code.claude.com/docs/en/output-styles

---

## 6. Inventory: project `.claude/` and `~/.claude/`

Canonical page: **"Explore the .claude directory"** — https://code.claude.com/docs/en/claude-directory

### 6.1 Project root + `.claude/`
| Path | Commit | When it loads / what it does |
|-|-|-|
| `CLAUDE.md` (or `.claude/CLAUDE.md`) | ✓ | Session start |
| `CLAUDE.local.md` | ✗ | Session start, after CLAUDE.md |
| `AGENTS.md` (root, `.claude/`, any dir) | ✓ | In place of CLAUDE.md when none exists |
| `.mcp.json` | ✓ | Project MCP servers; approved servers connect at start, tool schemas deferred (tool search) |
| `.worktreeinclude` | ✓ | Gitignored files to copy into new worktrees (`.gitignore` syntax) |
| `.claude/settings.json` | ✓ | Start; hot-reloaded. Permissions, hooks, env, model, plugins... |
| `.claude/settings.local.json` | ✗ | Start; personal overrides; auto-gitignored |
| `.claude/rules/*.md` (recursive) | ✓ | No `paths`: start. With `paths`: on matching file access |
| `.claude/skills/<name>/SKILL.md` | ✓ | Invoked via `/name` or when Claude matches the task (also nested `<subdir>/.claude/skills/`, lazy) |
| `.claude/commands/*.md` | ✓ | Legacy single-file commands — **"Custom commands have been merged into skills"**; still work; skill wins on name clash |
| `.claude/agents/*.md` | ✓ | Subagents (need `name`, `description` frontmatter) |
| `.claude/output-styles/*.md` | ✓ | Read at startup |
| `.claude/workflows/*.js` | ✓ | Dynamic workflows (when workflows on), each runs as `/<name>` |
| `.claude/agent-memory/<agent>/MEMORY.md` | ✓ | Subagent memory (`memory: project`); first 200 lines/25KB into subagent system prompt |
| `.claude/worktrees/` | — | Claude's own git worktrees |
- Hooks are **not** a separate file: they live in the `hooks` key of settings.json (plugins use `hooks/hooks.json`).

### 6.2 `~/.claude/` (user/global) + home
| Path | What |
|-|-|
| `~/.claude.json` | Account, trust decisions, personal MCP servers, global config/UI toggles |
| `~/.claude/CLAUDE.md` | Global instructions, every project |
| `~/.claude/settings.json` | User settings |
| `~/.claude/rules/` | User rules (same format) |
| `~/.claude/skills/`, `commands/`, `agents/`, `output-styles/`, `workflows/` | Personal versions available in all projects |
| `~/.claude/agent-memory/` | Subagent memory (`memory: user`) |
| `~/.claude/keybindings.json` | Custom shortcuts (`/keybindings`), hot-reloaded |
| `~/.claude/themes/*.json` | Custom themes (`/theme`), hot-reloaded |
| `~/.claude/projects/<project>/memory/` | Auto memory (`MEMORY.md` + topic files) |
| `~/.claude/plugins/` | Installed plugins/marketplaces |
| App data | `projects/<project>/<session>.jsonl` transcripts, `file-history/` (checkpoints), `plans/`, `debug/`, `paste-cache/`, `tasks/`, `shell-snapshots/`, `backups/`, `history.jsonl`, `stats-cache.json`, `remote-settings.json`, `.credentials.json`, `usage-data/` |
- `CLAUDE_CONFIG_DIR` relocates all `~/.claude` paths (and `.claude.json`).
- Retention sweep: files older than `cleanupPeriodDays` (default 30) deleted; auto memory exempt. `claude purge [path] [--dry-run|--yes|--all|-i]` deletes a project's state (was `claude project purge` before v2.1.288).
- Scratchpad: `/tmp/claude-<uid>/<project>/<session-id>/scratchpad/` (Linux).

### 6.3 Frontmatter fields by file type (from claude-directory)
| File | Fields |
|-|-|
| `skills/<name>/SKILL.md` | `name`, `description`, `when_to_use`, `argument-hint`, `arguments`, `disable-model-invocation`, `user-invocable`, `allowed-tools`, `disallowed-tools`, `model`, `effort`, `context`, `agent`, `background`, `hooks`, `paths`, `shell`, `metadata`, `license`, `compatibility` |
| `commands/*.md` | Skill fields except `name` and `paths` |
| `agents/*.md` | `name`, `description`, `tools`, `disallowedTools`, `model`, `permissionMode`, `maxTurns`, `autoCompactWindow`, `skills`, `mcpServers`, `hooks`, `memory`, `background`, `effort`, `isolation`, `color`, `initialPrompt`, `omitClaudeMd`, `experimental` |
| `output-styles/*.md` | `name`, `description`, `keep-coding-instructions`, `force-for-plugin` |
| `rules/*.md` | `paths` |

### 6.4 Skill location precedence (https://code.claude.com/docs/en/skills)
- Enterprise (managed dir `.claude/skills/`) > Personal (`~/.claude/skills/`) > Project (`.claude/skills/`). Plugins namespaced `/plugin:skill`. Project skills load from cwd up to repo root; nested ones lazily.
- Note asymmetry: for skills, personal beats project; for output styles/workflows, project beats user.

### 6.5 "Choose the right file" (claude-directory)
| Want | Edit |
|-|-|
| Project context/conventions | `CLAUDE.md` |
| Allow/block tool calls | `settings.json` `permissions` or `hooks` |
| Script before/after tools | `settings.json` `hooks` |
| Env vars | `settings.json` `env` |
| Personal overrides | `settings.local.json` |
| `/name` prompt/capability | `skills/<name>/SKILL.md` |
| Specialized subagent | `agents/*.md` |
| Orchestrate subagents from script | `workflows/*.js` |
| MCP tools | `.mcp.json` |
| Response formatting | `output-styles/*.md` |

---

## Deprecated / changed (summary)
- `#` quick-memory shortcut **removed** (v2.0.70) — ask Claude to edit CLAUDE.md, or "remember..." → auto memory.
- `.claude/commands/` merged into skills (still works; skills preferred).
- `includeCoAuthoredBy` → `attribution` (v2.0.62). `ignorePatterns` → `permissions.deny`. `.claudeignore` has no effect. `disableArtifact` → `enableArtifact`. `keybindingFlavor` no effect (v2.1.261). `/vim` removed (v2.1.92).
- Output styles: deprecated v2.0.30, un-deprecated v2.0.32; `/output-style` deprecated v2.1.73, re-added v2.1.269; new built-ins Proactive and Concise.
- Default permission mode is now `auto` for interactive sessions (v2.1.283+); `-p`/SDK default Manual with denials (v2.1.302+).
- `bypassPermissions`/`auto` as `defaultMode` ignored in project/local settings (bypass since v2.1.257).
- `settings.local.json` moved to repo root (v2.1.211).
- Native AGENTS.md reading (v2.1.277+); `.claude/rules/` added v2.0.64.
- Bash `:*` suffix is still accepted but docs now use the space form `Bash(npm run *)`; the permission dialog writes the space form.
- Old docs domain docs.anthropic.com redirects to code.claude.com.

## Source URLs
- https://code.claude.com/docs/llms.txt
- https://code.claude.com/docs/en/memory
- https://code.claude.com/docs/en/claude-directory
- https://code.claude.com/docs/en/settings
- https://code.claude.com/docs/en/settings-reference
- https://code.claude.com/docs/en/managed-settings
- https://code.claude.com/docs/en/permissions
- https://code.claude.com/docs/en/permission-modes
- https://code.claude.com/docs/en/sandboxing
- https://code.claude.com/docs/en/security
- https://code.claude.com/docs/en/output-styles
- https://code.claude.com/docs/en/skills
- https://code.claude.com/docs/en/commands
- https://code.claude.com/docs/en/interactive-mode
- https://code.claude.com/docs/en/changelog
- https://docs.anthropic.com/en/docs/claude-code/memory (301 → code.claude.com)
