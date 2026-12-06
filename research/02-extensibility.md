# 02 — Claude Code Extensibility: Skills, Commands, Subagents, Hooks, MCP, Plugins

Research notes compiled 2026-11-21 from the official docs at `https://code.claude.com/docs/en/` (raw markdown fetched via the `.md` suffix; index at `https://code.claude.com/docs/llms.txt`). The old `docs.anthropic.com/en/docs/claude-code/*` URLs now redirect there (I checked: `.../claude-code/hooks` returns a 301 to `code.claude.com/docs/en/hooks`).
Every claim below comes from a page fetched during this research. Version numbers like "v2.1.xxx" are quoted from the docs.

---

## 0. The big picture: context cost and who triggers what

### Context cost by feature (verbatim table, features-overview)

| Feature | When it loads | What loads | Context cost |
| - | - | - | - |
| **CLAUDE.md** | Session start | Full content of each file that loads at session start | Every request |
| **Output styles** | Session start, and again when you switch styles | The active style's full instructions; nothing for the Default style | Every request |
| **Skills** | Session start + when used | Descriptions at start, full content when used | Low (descriptions every request)* |
| **MCP servers** | Session start | Tool names; full schemas on demand | Low until a tool is used |
| **Code intelligence** | After file edits and on demand | Diagnostics after edits; symbol locations on lookup | Low; reduces file reads elsewhere |
| **Subagents** | When spawned | Fresh context with specified skills, or the parent conversation for a fork | Isolated from main session |
| **Hooks** | On trigger | Nothing (runs externally) | Zero, unless hook returns additional context |

\*`disable-model-invocation: true` keeps a skill's description out of context. For a skill you didn't write, `skillOverrides` in settings does the same.

### Summary matrix (my synthesis, based on the docs)

| Feature | Enters context | Triggered by | Deterministic? |
|---|---|---|---|
| CLAUDE.md | Always, at session start (and again after compaction) | Harness | Yes (always loaded), but Claude still interprets it |
| Skill (default) | Name + description every turn; body only on invocation; supporting files only when Claude reads them | User (`/name`) **or** model (Skill tool, matching description) | No |
| Skill `disable-model-invocation: true` | Nothing until invoked | User only | — |
| Skill `user-invocable: false` | Description every turn | Model only | — |
| Skill `context: fork` | Body becomes a subagent's prompt (separate context); only the result comes back | User or model | — |
| Custom command (`.claude/commands/*.md`) | Same as a skill (commands were merged into skills) | User or model | — |
| Subagent | Description in the main context (for delegation); own isolated window when it runs; summary returns | Model (automatic delegation), user (natural language, @-mention, `--agent`) | No |
| Hook | Zero, unless it returns `additionalContext`, plain stdout on some events, or a block reason | Harness, on a lifecycle event | **Yes** |
| MCP tools | Tool names + server instructions at start (tool search on by default); full schema on demand; results when called | Model calls tools; user @-mentions resources; user runs prompts as `/` commands | — |
| Plugin | Whatever its components add (each model-invocable skill/agent description is in context every turn) | User installs/enables; components keep their own triggers | — |

From features-overview ("Hook vs Skill" tab): hooks are "Triggered by Lifecycle events such as `PostToolUse` or `SessionStart`" and have "Determinism: Fires on its event without Claude deciding", while skills are triggered by "You typing `/<name>`, or Claude matching the description to your task" and "Claude interprets the instructions; outcome can vary". "**Put guardrails in hooks.** An instruction like 'never edit `.env`' in CLAUDE.md or a skill is a request, not a guarantee. A `PreToolUse` hook that blocks the edit is enforcement."

### How layers override (features-overview)
- **CLAUDE.md**: additive across all levels.
- **Skills and subagents**: override by name. "managed > user > project for skills; managed > CLI flag > project > user > plugin for subagents". Plugin skills are namespaced so they don't collide.
- **MCP servers**: override by name: local > project > user.
- **Hooks**: merge. "all registered hooks fire for their matching events regardless of source."

### Suggested adoption order (features-overview "Build your setup over time")
| Trigger | Add |
|---|---|
| Claude gets a convention or command wrong twice | CLAUDE.md |
| You keep typing the same prompt to start a task | user-invocable skill |
| You paste the same playbook into chat for the third time | skill |
| You keep copying data from a browser tab Claude can't see | MCP server |
| A side task floods your conversation with output you won't reference again | subagent |
| You want something to happen every time without asking | hook |
| A second repository needs the same setup | plugin |

### What survives compaction (context-window page)
| Mechanism | After compaction |
|---|---|
| Project-root CLAUDE.md and unscoped rules | Re-injected from disk |
| Skill descriptions | Rebuilt and re-injected (v2.1.304+) |
| Invoked skill bodies | Re-injected, capped at 5,000 tokens per skill and 25,000 tokens total; oldest dropped first |
| Rules with `paths:` / nested CLAUDE.md | Reloaded on demand |
| Context that hooks added earlier | Summarized with the rest of the conversation |
| SessionStart hooks matching the `compact` source | Run again; their output is added |
| Background subagents | Keep running |

Example token counts from the docs' illustrative session: system prompt 4,200; MCP tool names 120; skill descriptions 450; project CLAUDE.md 1,800; one subagent's summary only 420 tokens in the main context, while the subagent itself used another 9,890 in its own window.

Sources: https://code.claude.com/docs/en/features-overview.md, https://code.claude.com/docs/en/context-window.md

---

## 1. Skills

### What a skill is
"Skills extend what Claude can do. Create a `SKILL.md` file with instructions, and Claude adds it to its toolkit. Claude uses skills when relevant, or you can invoke one directly with `/skill-name`." "Unlike CLAUDE.md content, a skill's body loads only when it's used, so long reference material costs almost nothing until you need it."

- **Agent Skills open standard**: "Claude Code skills follow the [Agent Skills](https://agentskills.io) open standard, which works across multiple AI tools. Claude Code extends the standard with additional features like invocation control, subagent execution, and dynamic context injection."
- Two kinds of content: **reference content** (conventions and knowledge applied inline) and **task content** (step-by-step actions, often with `disable-model-invocation: true`).

### Locations (where skills load)
| Location | Path | Loads in |
| :- | :- | :- |
| Enterprise | `.claude/skills/<skill-name>/SKILL.md` in the managed settings directory (for example `/etc/claude-code/.claude/skills/` on Linux) | All users on machines where the org deploys it |
| Personal | `~/.claude/skills/<skill-name>/SKILL.md` | All your projects on this machine (not Cowork or cloud sessions) |
| Project | `.claude/skills/<skill-name>/SKILL.md` | Sessions in this repository (commit it to share) |
| Nested | `<subdir>/.claude/skills/<skill-name>/SKILL.md` | Sessions started in/below `<subdir>`; otherwise loads the first time Claude reads or edits a file there |
| Additional directory | `.claude/skills/...` inside a dir passed with `--add-dir` | That session |
| Plugin | `<plugin>/skills/<skill-name>/SKILL.md` | Wherever the plugin is enabled, as `/plugin-name:skill-name` |
| claude.ai account | Skills enabled for your claude.ai account | Cowork, cloud sessions, and terminal sessions signed in with that account (`/anthropic-skills:<name>`) |

- Project skills load from `.claude/skills/` in the start directory **and every parent up to the repo root** (good for monorepos).
- **Live reload**: Claude Code watches `~/.claude/skills/`, the project `.claude/skills/`, and `--add-dir` skills dirs, so edits apply without a restart. `/reload-skills` forces a re-scan.
- **Same-name resolution**: enterprise > personal > project. A skill beats a `.claude/commands/` file with the same name. A user skill replaces a bundled skill or built-in command of the same name, but not its aliases. Plugin skills never collide because they're namespaced.
- Reserved folder names: `synced` and `anthropic-skills`.

### Progressive disclosure (three levels)
From the Agent Skills spec (agentskills.io/specification):
1. **Metadata** (~100 tokens): `name` + `description` "loaded at startup for all skills"
2. **Instructions** (<5000 tokens recommended): the full `SKILL.md` body, "loaded when the skill is activated"
3. **Resources** (as needed): files in `scripts/`, `references/`, `assets/` "loaded only when required"

Claude Code specifics (skills page):
- "In a regular session, skill descriptions are loaded into context so Claude knows what's available, but full skill content only loads when invoked. Subagents with preloaded skills work differently: the full skill content is injected at startup."
- The combined `description` + `when_to_use` text is **truncated at 1,536 characters** in the skill listing (configurable with `skillListingMaxDescChars`).
- The whole listing has a **budget of 1% of the model's context window** (`skillListingBudgetFraction`, or the `SLASH_COMMAND_TOOL_CHAR_BUDGET` env var). On overflow, descriptions of the least-used skills are dropped first, but every name always stays listed.
- **Skill content lifecycle**: "the rendered `SKILL.md` content enters the conversation as a single message and stays there across later turns." Claude Code doesn't re-read the file on later turns. Re-invoking with identical rendered content adds only a short "already loaded" note.
- After auto-compaction: the most recent invocation of each skill is re-attached, keeping the first 5,000 tokens; 25,000-token combined budget, most recent first. So "put the most important instructions near the top of `SKILL.md`."
- Tips: keep `SKILL.md` under 500 lines; "Every skill in the skill listing adds to your context on every turn, whether or not Claude ever uses it." `/skill-doctor` (v2.1.252+) reports each skill's cost and usage; `/context` has a Skills row; `/skills` lists skills (press `t` to sort by token count).

### SKILL.md frontmatter reference (Claude Code accepts all of these)
"All fields are optional. Only `description` is recommended." Unknown fields are ignored silently. Field names are kebab-case, except `when_to_use`. The frontmatter is read only if `---` is on line 1. Malformed YAML means the skill still loads with no fields set.

| Field | Purpose |
| :- | :- |
| `name` | Command name in the `/` menu. Defaults to the directory name |
| `description` | Recommended. What it does and when to use it; Claude uses it to decide on auto-invocation. If omitted, the first non-empty body line is used |
| `when_to_use` | Extra trigger phrases; appended to `description`, counts toward the 1,536-char cap |
| `argument-hint` | Autocomplete hint, for example `[issue-number]` |
| `arguments` | Named positional args for `$name` substitution (space-separated string or YAML list) |
| `disable-model-invocation` | `true` = Claude can't invoke it on its own; also can't be preloaded into subagents. Default `false` |
| `user-invocable` | `false` = hidden from the `/` menu; only Claude can invoke it. Default `true` |
| `allowed-tools` | Tools pre-approved (no permission prompt) **during the turn that invokes the skill**; the grant clears on your next message. Does NOT restrict the available tools |
| `disallowed-tools` | Tools removed from the pool while the skill is active (clears on your next message) |
| `model` | Model for the rest of the current turn (or `inherit`); with `context: fork`, the forked subagent's model |
| `effort` | `low`/`medium`/`high`/`xhigh`/`max` for the current turn (or the fork) |
| `context` | `fork` = run in a forked subagent context |
| `agent` | Subagent type to use with `context: fork` (`Explore`, `Plan`, `general-purpose`, or a custom agent). Default `general-purpose` |
| `background` | Only with `context: fork`; `false` = wait for the result in the same turn. Default `true` |
| `hooks` | Hooks registered when the skill is invoked; they stay for the rest of the session |
| `paths` | Globs that activate the skill (same format as path-specific rules) |
| `shell` | `bash` (default) or `powershell`, for `` !`cmd` `` blocks |
| `metadata` | Free-form map; Claude Code ignores it |
| `license` | Agent Skills spec field; accepted but ignored |
| `compatibility` | Agent Skills spec field (<=500 chars); accepted but ignored |

**Portability**: claude.ai uploads, the Skills API, and `package_skill.py` accept only the six spec fields: `name`, `description`, `license`, `compatibility`, `metadata`, `allowed-tools`. Any other field is a hard error there: `Unexpected key(s) in SKILL.md frontmatter: argument-hint. Allowed properties are: allowed-tools, compatibility, description, license, metadata, name`.
Agent Skills spec constraints: `name` required, max 64 chars, lowercase letters, digits, and hyphens only; `description` required, max 1024 chars; `allowed-tools` marked "(Experimental)".

### Invocation control and context loading (verbatim table)
| Frontmatter | You can invoke | Claude can invoke | When loaded into context |
| :- | :- | :- | :- |
| (default) | Yes | Yes | Description in context, full skill loads when invoked |
| `disable-model-invocation: true` | Yes | Not on its own | Description not in context, full skill loads when invoked |
| `user-invocable: false` | No | Yes | Description in context, full skill loads when invoked |

- `/deploy staging` at the **start** of a message runs the skill directly. `go ahead and /deploy to staging` (mid-message) only grants Claude permission to run it for that message.
- `skillOverrides` setting (written by the `/skills` menu to `.claude/settings.local.json`) has four values: `"on"`, `"name-only"`, `"user-invocable-only"`, `"off"`. It doesn't apply to plugin skills (manage those through `/plugin`).
- Permission rules: deny `Skill` to turn off all skills; `Skill(commit)` exact, `Skill(review-pr *)` prefix.

### String substitutions
| Variable | Meaning |
| :- | :- |
| `$ARGUMENTS` | All args as typed. If no placeholder exists, Claude Code appends `ARGUMENTS: <value>` |
| `$ARGUMENTS[N]` | Arg by **0-based** index |
| `$N` | Shorthand: **`$0` is the first arg, `$1` the second** (0-based; a common gotcha) |
| `$name` | Named arg from `arguments:` frontmatter |
| `${CLAUDE_SESSION_ID}`, `${CLAUDE_EFFORT}` | Session ID, current effort level |
| `${CLAUDE_SKILL_DIR}` | The skill's directory (use it for bundled scripts) |
| `${CLAUDE_PROJECT_DIR}` | Project root |
| `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}` | Plugin skills only |

Args use shell-style quoting: `/my-skill "hello world" second` makes `$0`=`hello world` and `$1`=`second`. Escape with `\$1.00`.

### Dynamic context injection (`!` bash execution)
"The `` !`<command>` `` syntax runs shell commands before the skill content is sent to Claude. The command output replaces the placeholder." Multi-line form: a fenced block opened with ```` ```! ````.
- `!` must be at line start or after whitespace.
- **Runs at render time, before Claude sees anything (harness, not the model).** The output is not re-scanned.
- A failed command aborts the whole invocation (`Shell command failed for pattern "..."`). Commands run under permission rules without prompting; a deny-rule match aborts. Use `allowed-tools` to pre-approve them.
- Turn it off for user/project/plugin skills with `"disableSkillShellExecution": true` (most useful in managed settings).
- Including `ultrathink` anywhere in a skill requests deeper reasoning.

Example (docs):
```yaml
---
name: pr-summary
description: Summarize changes in a pull request
context: fork
agent: Explore
allowed-tools: Bash(gh *)
---

## Pull request context
- PR diff: !`gh pr diff`
- PR comments: !`gh pr view --comments`
- Changed files: !`gh pr diff --name-only`

## Your task
Summarize this pull request...
```

First-skill example (docs, `~/.claude/skills/summarize-changes/SKILL.md`):
```yaml
---
description: Summarizes uncommitted changes and flags anything risky. Use when the user asks what changed, wants a commit message, or asks to review their diff.
---

## Current changes

!`git diff HEAD`

## Instructions

Summarize the changes above in two or three bullet points, then list any risks you notice such as missing error handling, hardcoded values, or tests that need updating. If the diff is empty, say there are no uncommitted changes.
```

Pre-approved script pattern:
```yaml
---
name: render-chart
description: Render a chart from a CSV file
allowed-tools: Bash(${CLAUDE_SKILL_DIR}/scripts/render.sh *)
---

Run `${CLAUDE_SKILL_DIR}/scripts/render.sh <csv-file>` to render the chart.
```

### Supporting files
```text
my-skill/
├── SKILL.md (required - overview and navigation)
├── reference.md (detailed API docs - loaded when needed)
├── examples.md (usage examples - loaded when needed)
└── scripts/
    └── helper.py (utility script - executed, not loaded)
```
Reference them from SKILL.md (`- For complete API details, see [reference.md](reference.md)`) so Claude knows when to load each one. The Agent Skills spec recommends keeping references one level deep. Features-overview also says skills (like CLAUDE.md) "Can include files ... with `@path` imports".

### Running skills in a subagent (`context: fork`)
- "Claude Code starts a new subagent of the type set in the `agent` field and gives it the skill content as its prompt. The subagent doesn't see your conversation history."
- **Despite the name, it is NOT a fork of the conversation** (that's `/subtask` or a real fork).
- It runs in the **background** by default (`background: false` makes it wait). It always waits in `-p` mode and the SDK.
- A backgrounded fork gets the narrower background-subagent tool set, and its edits aren't covered by `/rewind` checkpoints.
- Warning: "`context: fork` only makes sense for skills with explicit instructions." A guidelines-only skill returns nothing useful.

| Approach | System prompt | Task | Also loads |
| :- | :- | :- | :- |
| Skill with `context: fork` | From agent type | SKILL.md content | CLAUDE.md, per the agent's startup context |
| Subagent with `skills` field | Subagent's markdown body | Claude's delegation message | Preloaded skills + CLAUDE.md |

### Bundled skills
"Claude Code includes a set of bundled skills, such as `/doctor`, `/code-review`, `/batch`, `/debug`, `/loop`, and `/claude-api`. Bundled skills are prompt-based ... Most built-in commands instead execute fixed logic directly." Turn them off with `disableBundledSkills`.

### Troubleshooting notes
- Not triggering: put keywords in the description, check `What skills are available?`, invoke with `/name`, run `claude plugin validate .claude/skills` to find broken frontmatter.
- Triggers too often: make the description more specific, or set `disable-model-invocation: true`.
- Claude stops following it: rules that must always hold belong in a hook; re-invoke after compaction.

Sources: https://code.claude.com/docs/en/skills.md, https://agentskills.io/specification.md, https://code.claude.com/docs/en/features-overview.md

---

## 2. Slash commands / custom commands

### Status: merged into skills (changed)
> "**Custom commands have been merged into skills.** Your existing `.claude/commands/` files keep working. Claude can invoke them without you typing the command."
- `.claude/commands/deploy.md` and `.claude/skills/deploy/SKILL.md` both create `/deploy`. If both exist, **the skill wins**.
- Command files support the same frontmatter as skills **except `name` and `paths`**. "Prefer a skill for new work, since skills also support supporting files."
- Naming: `.claude/commands/deploy.md` → `/deploy`; subdirectory `.claude/commands/frontend/component.md` → `/frontend:component`.
- To stop Claude auto-invoking a legacy command, add `disable-model-invocation: true`.
- In plugins, `commands/` is "the older format, and skills supersede them for new work".
- So `$ARGUMENTS`, `$0`/`$1` (0-based), `!` bash injection, and frontmatter all work the same as in skills (section 1).

### How commands are parsed (commands page)
- "A command is only recognized at the start of your message. Text that follows the command name becomes its arguments."
- At the terminal you can stack skills: `/skill-a /skill-b do XYZ` loads both. Up to six skills can be chained. Through `-p` or the SDK, only the first one loads.
- A command sent while Claude is responding is queued (some, like `/status`, `/tasks`, `/usage`, run immediately).

### Built-in commands worth teaching (from the "All commands" table)
| Command | What it does (docs wording, condensed) |
|---|---|
| `/context [all]` | "Visualize current context usage as a colored grid", with optimization suggestions; `all` expands the per-item breakdown |
| `/compact [instructions]` | "Free up context by summarizing the conversation so far", with optional focus instructions |
| `/clear [name]` | "Start a new conversation with empty context." Aliases `/reset`, `/new` |
| `/rewind` | "Rewind the conversation and/or code to a previous point, or summarize from a selected message." Aliases `/checkpoint`, `/undo` |
| `/agents` | **Changed:** now just "Print a reminder to ask Claude to create or manage subagents, or to edit `.claude/agents/` or `~/.claude/agents/` directly. On v2.1.197 and earlier, opens an interactive interface" |
| `/hooks` | "View hook configurations" (read-only browser that labels each hook's source) |
| `/mcp [reconnect\|enable\|disable ...]` | "Manage MCP server connections and OAuth authentication" |
| `/plugin [subcommand]` | Plugin manager (Discover / Installed / Marketplaces / Errors tabs); subcommands `list`, `install`, `enable`, `disable`, `marketplace add`... |
| `/reload-plugins [--force]` | Apply plugin changes without a restart |
| `/reload-skills` | Re-scan skill and command dirs |
| `/skills` | List skills; cycle visibility; `t` sorts by token count |
| `/memory` | Edit CLAUDE.md files, toggle and view auto memory |
| `/permissions` | Manage allow/ask/deny rules |
| `/init` | Generate a starter CLAUDE.md (`CLAUDE_CODE_NEW_INIT=1` for an interactive flow covering skills and hooks too) |
| `/btw [question]` | Side question that isn't added to the conversation history |
| `/tasks` | Background work, including finished subagents (alias `/bashes`) |
| `/doctor` | Bundled **Skill**: setup checkup (alias `/checkup`) |
| `/code-review`, `/batch`, `/debug`, `/loop` | Bundled **Skills** |
| `/security-review` | Security review of the branch diff |
| `/model`, `/effort`, `/plan`, `/resume`, `/usage` (`/cost` alias), `/status`, `/add-dir` | Other session controls |

- Only a few built-ins are reachable by the model through the Skill tool: "A few built-in commands are also available through the Skill tool, including `/init` and `/security-review`. Other built-in commands such as `/compact` are not."
- **MCP prompts appear as commands**: `/servername:promptname (MCP)` or `/mcp__servername__promptname` (see section 5).

Sources: https://code.claude.com/docs/en/skills.md, https://code.claude.com/docs/en/commands.md (note: `https://code.claude.com/docs/en/slash-commands.md` now serves the skills page)

---

## 3. Subagents

### Concept
"Subagents are specialized AI assistants that handle specific types of tasks. Use one when a side task would flood your main conversation with search results, logs, or file contents you won't reference again: the subagent does that work in its own context and returns only the summary." "Each subagent runs in its own context window with a custom system prompt, specific tool access, and independent permissions." Subagent requests count toward the same usage limits as the main session.

- **What enters the main context**: each subagent's `description` (for delegation). There's a startup warning if custom subagents' combined descriptions exceed **15,000 tokens**. The system prompt "only loads when that subagent runs".
- **What comes back**: only the final result/summary (plus a small metadata trailer, per context-window). The parent receives an agent ID so it can resume.
- Feature tab: "Context window impact: Uses a separate window with its own input and output tokens."

### Built-in subagents
| Agent | Model | Tools | Purpose / notes |
|---|---|---|---|
| **Explore** | Parent's model (Opus via the `opus` alias when the parent runs Fable on subscription/Console) | Bash + MCP tools; Edit, Write, NotebookEdit excluded (not strictly read-only — corrected 2026-12-06, see 04) | Codebase search. Claude passes a thoroughness level: **quick**, **medium**, **very thorough**. Starts **without CLAUDE.md and git status** |
| **Plan** | Inherits parent | Read-only | Used in plan mode for research. Also starts without CLAUDE.md and git status |
| **general-purpose** | Parent's model | All tools available to subagents | Complex multi-step tasks needing both exploration and action |
| `claude` | Follows the model order | All | Catch-all; default agent for background sessions |
| `statusline-setup` | Sonnet | — | `/statusline` |
| `claude-code-guide` | Haiku | — | Questions about Claude Code features |
| `web-fetch` | Haiku | — | Reading web pages in sessions that use it |

Turn them off with `permissions.deny: ["Agent(Explore)"]`, deny `Agent` entirely, set `CLAUDE_CODE_DISABLE_EXPLORE_PLAN_AGENTS=1`, or set `CLAUDE_AGENT_SDK_DISABLE_BUILTIN_AGENTS=1` (SDK and `-p`).
**Renamed:** "In version 2.1.63, the Task tool was renamed to Agent. Existing `Task(...)` references in settings and agent definitions still work as aliases."

### Scopes and priority
| Location | Scope | Priority |
| :- | :- | :- |
| Managed settings (`.claude/agents/` in managed dir) | Organization-wide | 1 (highest) |
| `--agents` CLI flag (JSON) | Current session | 2 |
| `.claude/agents/` | Current project (walks up to repo root; closest wins) | 3 |
| `~/.claude/agents/` | All your projects | 4 |
| Plugin's `agents/` directory | Where the plugin is enabled | 5 (lowest) |

- Directories are scanned recursively. Identity comes from the `name` field only, not the path (except in plugins, where subfolders become part of the name: `my-plugin:review:security`).
- Files are watched, so edits apply within seconds without a restart (but not in `--add-dir` dirs).
- **Plugin subagents ignore `hooks`, `mcpServers`, `permissionMode`** (and `initialPrompt`) for security reasons.

### File format
```markdown
---
name: code-reviewer
description: Reviews code for quality and best practices
tools: Read, Glob, Grep
model: sonnet
---

You are a code reviewer. When invoked, analyze the code and provide
specific, actionable feedback on quality, security, and best practices.
```
"The body becomes the system prompt ... Subagents receive this system prompt plus basic environment details like the working directory, not the Claude Code system prompt."

### Frontmatter fields (camelCase; only `name` and `description` are required)
| Field | Notes |
| :- | :- |
| `name` | Required. <=256 chars, no `:`; hooks see it as `agent_type` |
| `description` | Required. When to delegate ("use proactively" encourages delegation) |
| `tools` | Allowlist (comma string or YAML list). Inherits all subagent tools if omitted. `Agent(worker, researcher)` restricts spawnable types (only for `--agent` main thread) |
| `disallowedTools` | Denylist, applied first |
| `model` | `sonnet`, `opus`, `haiku`, `fable`, full ID (for example `claude-opus-5-5`), or `inherit` |
| `permissionMode` | `default`, `acceptEdits`, `auto`, `dontAsk`, `bypassPermissions`, `plan` (`manual` = alias for `default`). Overridden if the parent is in bypass, acceptEdits, auto, or plan |
| `maxTurns` | Turn cap; output marked partial, can be resumed |
| `autoCompactWindow` | Lower auto-compact window (>=100000) |
| `skills` | **Preload full skill content at startup** (up to 32). Can't preload `disable-model-invocation: true` skills |
| `mcpServers` | Names of configured servers or inline definitions, scoped to this subagent |
| `hooks` | Lifecycle hooks scoped to this subagent (`Stop` becomes `SubagentStop`) |
| `memory` | `user` (`~/.claude/agent-memory/<name>/`), `project` (`.claude/agent-memory/<name>/`), `local` (`.claude/agent-memory-local/<name>/`). Injects the first 200 lines / 25KB of `MEMORY.md`; auto-enables Read/Write/Edit |
| `background` | `true` = always background |
| `omitClaudeMd` | Start without user/project/local CLAUDE.md |
| `effort` | Effort level |
| `isolation` | `worktree` = temp git worktree, auto-cleaned if unchanged |
| `color` | UI color |
| `initialPrompt` | First user turn when run as the main agent via `--agent` |
| `experimental` | `cacheTtl: 5m|1h` |

Model resolution order: per-invocation `model` param → frontmatter `model` → `CLAUDE_CODE_SUBAGENT_MODEL` → parent's model.

### What loads at startup (non-fork subagent)
- System prompt: the agent's own prompt + environment details (not the Claude Code system prompt)
- Task message: the delegation prompt Claude writes
- CLAUDE.md files (all levels), except for Explore, Plan, web-fetch, and `omitClaudeMd`
- Git status snapshot (not for Explore and Plan)
- Preloaded skills (`skills:` field)
- Sibling roster (if `SendMessage` is available and other agents are named)
- **Not inherited**: conversation history, skills already invoked, files already read, output style, auto memory. "If a rule must [reach the subagent] ... restate it in the prompt you give Claude when delegating."

### Tools
Subagents inherit built-in and MCP tools, minus `Agent` (at the depth limit), `AskUserQuestion`, `EnterPlanMode`, `ExitPlanMode` (unless in plan mode), and a few others. **Background subagents** also get a narrower built-in set (they keep Read, Grep, Glob, Bash, Edit, Write, WebFetch, Skill, MCP tools, etc.).

### How they're invoked
1. **Automatic delegation**: "Claude automatically delegates tasks based on the task description in your request, the `description` field in subagent configurations, and current context." (model-triggered)
2. **Natural language**: "Use the test-runner subagent to fix failing tests" (Claude still decides)
3. **@-mention**: `@"code-reviewer (agent)" look at the auth changes` or typed `@agent-<name>` / `@agent-my-plugin:code-reviewer`. "Tells Claude to run the subagent for one task"; Claude still writes the task prompt (corrected 2026-12-06, see 04).
4. **Session-wide**: `claude --agent code-reviewer` or `"agent": "code-reviewer"` in `.claude/settings.json`. The main thread takes on that agent's system prompt (replacing the default one), tools, and model.
5. **CLI-defined**: `--agents '{...}'` JSON:
```bash
claude --agents '{
  "code-reviewer": {
    "description": "Expert code reviewer. Use proactively after code changes.",
    "prompt": "You are a senior code reviewer. Focus on code quality, security, and best practices.",
    "tools": ["Read", "Grep", "Glob", "Bash"],
    "model": "sonnet"
  }
}'
```
(`prompt` = body. In `-p` mode, a JSON file path is also accepted, v2.1.281+.)

### Foreground vs background (changed recently)
- "With nothing configured, a subagent other than `web-fetch` that Claude spawns from your main conversation starts in the background."
- **Fork mode is on by default** (from v2.1.302; in interactive terminals since v2.1.232). While it's on, Claude can't wait on a subagent in interactive sessions. Set `CLAUDE_CODE_FORK_SUBAGENT=0` to let Claude wait. `Ctrl+B` backgrounds a running task.
- Background subagents surface permission prompts in the main session. Results "reach Claude as a completion notification in a later turn."
- `/tasks` lists background work.
- Nesting: subagents can spawn subagents up to **3 layers** deep (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`). Concurrency limit is **20** (`CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`).
- **Resume**: Claude uses `SendMessage` with the agent ID or name; the subagent keeps its full history.
- **Forks**: "A fork is a subagent that inherits the entire conversation so far instead of starting fresh." It shares the parent's prompt cache (cheaper). Start one yourself with `/subtask <task>`. Only its final result returns.

| | Fork | Non-fork subagent |
|:-|:-|:-|
| Context | Full conversation history | Fresh context with the prompt you pass |
| System prompt and tools | Same as parent | From definition file, filtered for background |
| Prompt cache | Shared with parent | Separate |

### When to use (docs)
Main conversation: frequent back-and-forth, shared multi-phase context, quick changes, latency matters. Subagents: verbose output, tool restrictions, self-contained work that can return a summary. Skills instead: "reusable prompts or workflows that run in the main conversation context". `/btw` for a question about something already in context.

### Example from docs
```markdown
---
name: code-reviewer
description: Expert code review specialist. Proactively reviews code for quality, security, and maintainability. Use immediately after writing or modifying code.
tools: Read, Grep, Glob, Bash
model: inherit
---

You are a senior code reviewer ensuring high standards of code quality and security.

When invoked:
1. Run git diff to see recent changes
2. Focus on modified files
3. Begin review immediately
...
```

Sources: https://code.claude.com/docs/en/sub-agents.md, https://code.claude.com/docs/en/features-overview.md, https://code.claude.com/docs/en/commands.md

---

## 4. Hooks

### Concept
"Hooks are user-defined shell commands, HTTP endpoints, MCP tool calls, LLM prompts, or subagents that execute automatically at specific points in Claude Code's lifecycle." **Harness-triggered and deterministic. Zero context cost unless they return output.** (Plugins can also register JS-function hooks as "mods", covered separately in the docs.)

Cadences: per session (`SessionStart`, `SessionEnd`); per turn (`UserPromptSubmit`, `Stop`, `StopFailure`); per tool call (`PreToolUse`, `PostToolUse`).

### All hook events (exact list from the reference table)
| Event | When it fires |
| :- | :- |
| `SessionStart` | When a session begins or resumes |
| `Setup` | `--init-only`, or `--init`/`--maintenance` in `-p` mode (CI prep) |
| `UserPromptSubmit` | When a prompt is submitted, before Claude processes it |
| `UserPromptExpansion` | When a user-typed command expands into a prompt; can block |
| `PreToolUse` | Before a tool call executes; can block |
| `PermissionRequest` | When a tool call needs a permission decision |
| `PermissionDenied` | When auto mode denies a tool call |
| `PostToolUse` | After a tool call succeeds |
| `PostToolUseFailure` | After a tool call fails |
| `PostToolBatch` | After a full batch of parallel tool calls resolves, before the next model call |
| `Notification` | When Claude Code sends a notification |
| `MessageDisplay` | While assistant message text is displayed |
| `SubagentStart` | When a subagent is spawned |
| `SubagentStop` | When a subagent finishes |
| `TaskCreated` | When a task is being created via `TaskCreate` |
| `TaskCompleted` | When a task is being marked as completed |
| `Stop` | When Claude finishes responding |
| `StopFailure` | When the turn ends due to an API error |
| `TeammateIdle` | When an agent-team teammate is about to go idle |
| `InstructionsLoaded` | When a CLAUDE.md or `.claude/rules/*.md` file is loaded |
| `ConfigChange` | When a configuration file changes during a session |
| `CwdChanged` | When the working directory changes |
| `DirectoryAdded` | When a working directory is added via `/add-dir` |
| `FileChanged` | When a watched file changes on disk |
| `WorktreeCreate` | When a worktree is being created; replaces default git behavior |
| `WorktreeRemove` | When a hook-created worktree is removed |
| `PreCompact` | Before context compaction |
| `PostCompact` | After compaction completes |
| `PreModelSwitch` | Before a requested model switch; can block |
| `PostModelSwitch` | After the session's model changes |
| `Elicitation` | When an MCP server requests user input during a tool call |
| `ElicitationResult` | After a user responds to an MCP elicitation |
| `SessionEnd` | When a session terminates |

### Where hooks live
| Location | Scope |
|:-|:-|
| `~/.claude/settings.json` | All your projects |
| `.claude/settings.json` | Single project (committable) |
| `.claude/settings.local.json` | Single project, not committed |
| Managed policy settings | Organization-wide |
| Plugin `hooks/hooks.json` | When the plugin is enabled |
| Skill frontmatter | From invocation until the session ends (or `once`) |
| Subagent frontmatter | While that subagent runs |

Hooks from settings, managed policy, and plugins **also fire inside subagents** (input carries `agent_id`/`agent_type`). Entries merge across levels. `allowManagedHooksOnly` (managed) blocks user/project/local/plugin hooks. `"disableAllHooks": true` turns hooks off (but can't turn off managed hooks from a lower level).

### Config format (three levels: event → matcher group → handlers)
```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Edit|Write",
        "hooks": [
          { "type": "command", "command": "/path/to/lint-check.sh" }
        ]
      }
    ]
  }
}
```
**Matcher rules**: `"*"`, `""`, or omitted = all. Only letters/digits/`_`/`-`/space/`,`/`|` = exact string or list (`Edit|Write`). Anything else = unanchored JS regex (`^Notebook`, `mcp__memory__.*`). Case-sensitive. A matcher on an event without matcher support is silently ignored.
What the matcher filters: tool name (tool events); `startup|resume|clear|compact|fork` (SessionStart); `manual|auto` (Pre/PostCompact); agent type (Subagent*); notification type (`permission_prompt`, `idle_prompt`, ...); and so on. No matcher support: `UserPromptSubmit`, `Stop`, `PostToolBatch`, `TeammateIdle`, `TaskCreated`, `TaskCompleted`, `WorktreeCreate`, `WorktreeRemove`, `MessageDisplay`, `CwdChanged`.
**MCP tool matching**: `mcp__<server>__<tool>`. `mcp__memory` alone matches nothing (exact string), so use `mcp__memory__.*`. Plugin server tools are `mcp__plugin_<plugin>_<server>__<tool>`.
**`if` field** (per handler, tool events only): permission-rule syntax such as `"Bash(git *)"` or `"Edit(*.ts)"`. Best-effort; "use the permission system rather than a hook to enforce a hard allow or deny."

### Handler types (five)
| `type` | What it does | Default timeout |
|---|---|---|
| `command` | Shell command; JSON on stdin; exit code + stdout/stderr back. Fields: `command`, `args` (exec form, no shell), `async`, `asyncRewake`, `shell` (`bash`/`powershell`), `onFailure` (`continue`/`block`) | 600s |
| `http` | POSTs the JSON to `url`; response body uses the same JSON output. `headers`, `allowedEnvVars` | 600s |
| `mcp_tool` | Calls `tool` on configured MCP `server`, with `input` (supports `${tool_input.file_path}`) | 600s |
| `prompt` | Single-turn LLM evaluation; `prompt` with `$ARGUMENTS` placeholder; returns `{"ok": bool, "reason": "...", "impossible": bool}` | 30s |
| `agent` | **Experimental**: spawns a subagent with Read/Grep/Glob (up to 50 turns) that returns `{ok, reason}` | 60s |

Common fields: `type`, `if`, `timeout`, `statusMessage`, `once` (skill frontmatter only). The defaults drop to 30s on `UserPromptSubmit`/`PreModelSwitch`/`PostModelSwitch` and 10s on `MessageDisplay`. `SessionEnd` hooks share a 1.5s budget. Matching hooks run **in parallel**; identical handlers across settings files run once.
Not every event supports every type: `SessionStart` supports only `command` and `mcp_tool`; `Setup` only `command`; prompt and agent hooks work on tool events, `Stop`, `SubagentStop`, `UserPromptSubmit`, and a few others.

### Input (stdin JSON)
Common fields: `session_id`, `prompt_id`, `transcript_path`, `cwd`, `scratchpad_dir`, `permission_mode`, `effort`, `hook_event_name`, plus `agent_id`/`agent_type` inside subagents. Example `PreToolUse`:
```json
{
  "session_id": "abc123",
  "transcript_path": "/home/user/.claude/projects/.../transcript.jsonl",
  "cwd": "/home/user/my-project",
  "permission_mode": "default",
  "hook_event_name": "PreToolUse",
  "tool_name": "Bash",
  "tool_input": { "command": "npm test", "description": "Run test suite", "timeout": 120000, "run_in_background": false },
  "tool_use_id": "toolu_01ABC123..."
}
```
`Stop`/`SubagentStop` get `last_assistant_message` and `stop_hook_active`. There is no `$CLAUDE_MODEL` env var.

### Exit codes
- **0** = success. JSON on stdout is parsed and applied. Plain stdout is **added as context for Claude only on `UserPromptSubmit`, `UserPromptExpansion`, `SessionStart`, `PostModelSwitch`** (and becomes compaction instructions on `PreCompact`). Claude never sees stderr on exit 0.
- **2** = blocking error. Stderr is the reason; the effect depends on the event (table below).
- **Any other code** = non-blocking error; the action proceeds and a `<hook name> hook error` notice is shown. "Exit code 1 without valid JSON output is a non-blocking error ... If your hook is meant to enforce a policy, use `exit 2`." (Or set `onFailure: "block"`.)

Exit 2 per event (abridged): **Blocks**: `PreToolUse` (blocks the tool call), `UserPromptSubmit` (blocks and erases the prompt), `UserPromptExpansion`, `Stop` (Claude keeps going), `SubagentStop`, `TeammateIdle`, `TaskCreated`, `TaskCompleted`, `ConfigChange`, `PostToolBatch`, `PreCompact`, `PreModelSwitch`, `Elicitation`, `ElicitationResult`, `WorktreeCreate`/`Remove` (any non-zero). **Doesn't block**: `PostToolUse`/`PostToolUseFailure` (shows stderr to Claude; the tool already ran), `PermissionRequest` (exit 2 not honored; use the decision JSON), `Notification`, `SessionStart`/`SessionEnd`/`SubagentStart` (stderr to the user only), `InstructionsLoaded`, etc.

### JSON output
Universal fields: `continue` (false = stop processing entirely), `stopReason`, `systemMessage` (warning shown to the user), `terminalSequence` (notifications/bell), `suppressOutput` (has no effect). Strings are capped at **10,000 chars**; anything longer goes to a file with a 2,000-char preview.
`hookSpecificOutput.additionalContext` → wrapped in a system reminder and inserted where the hook fired (session start, next to the prompt, next to the tool result, end of turn). Docs advice: write it as factual statements, not imperative "system" commands, or it can trip prompt-injection defenses.

Decision patterns:
| Events | Pattern | Key fields |
|:-|:-|:-|
| UserPromptSubmit, UserPromptExpansion, PostToolUse, PostToolUseFailure, PostToolBatch, Stop, SubagentStop, ConfigChange, PreCompact | Top-level `decision` | `decision: "block"`, `reason` |
| PreToolUse | `hookSpecificOutput` | `permissionDecision` (`allow`/`deny`/`ask`/`defer`), `permissionDecisionReason`, `updatedInput`, `additionalContext` |
| PermissionRequest | `hookSpecificOutput` | `decision.behavior` (`allow`/`deny`), `decision.updatedInput` |
| PostToolUse | — | can also return `updatedToolOutput` |
| SessionStart, SubagentStart, PostModelSwitch | Context only | `additionalContext` (SessionStart also `initialUserMessage`, `watchPaths`, `sessionTitle`, `reloadSkills`) |
| Notification, SessionEnd, PostCompact, etc. | None | side effects only |

PreToolUse precedence across multiple hooks: `deny` > `defer` > `ask` > `allow`. **Deprecated:** top-level `decision`/`reason` for PreToolUse (`"approve"`/`"block"` map to `allow`/`deny`); use `hookSpecificOutput.permissionDecision` instead.
```json
{
  "hookSpecificOutput": {
    "hookEventName": "PreToolUse",
    "permissionDecision": "deny",
    "permissionDecisionReason": "Database writes are not allowed"
  }
}
```
Permissions interplay: a hook's `"deny"` "blocks the tool even in `bypassPermissions` mode or with `--dangerously-skip-permissions`"; a hook's `"allow"` doesn't bypass deny rules from settings. Stop-hook loops are capped at 8 consecutive blocks; check `stop_hook_active`.

### Environment variables / path placeholders
- `${CLAUDE_PROJECT_DIR}`: project root where the session started (also set for stdio MCP servers). It stays put when Claude enters a worktree; read `cwd` from the input for the current dir.
- `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}`: plugin install dir and persistent data dir. `CLAUDE_PLUGIN_OPTION_<KEY>` holds user config values.
- `CLAUDE_ENV_FILE` (SessionStart only): append `export` lines to persist env vars for later Bash commands.
- `$CLAUDE_CODE_REMOTE` = `"true"` in remote web environments.
- Prefer exec form (`"args": []`) for scripts referenced by a path placeholder; in shell form, double-quote the path.

### Example hooks (copied from docs)
**Block `rm` (exit 2):**
```bash
#!/bin/bash
# Reads JSON input from stdin, checks the command
input=$(cat)
command=$(jq -r '.tool_input.command' <<<"$input")

if [[ "$command" == rm* ]]; then
  echo "Blocked: rm commands are not allowed" >&2
  exit 2  # Blocking error: tool call is prevented
fi

exit 0  # No decision: the normal permission flow applies
```
Claude sees: `PreToolUse:Bash hook error: [${CLAUDE_PROJECT_DIR}/.claude/hooks/no-rm.sh]: Blocked: rm commands are not allowed`

**Auto-format after edits (`.claude/settings.json`):**
```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Edit|Write",
        "hooks": [
          {
            "type": "command",
            "command": "f=$(jq -r '.tool_input.file_path') && npx prettier --write --ignore-unknown \"$f\""
          }
        ]
      }
    ]
  }
}
```
**Protect files**: `.claude/hooks/protect-files.sh` checks `.tool_input.file_path` against `(".env" "package-lock.json" ".git/")` and exits 2. Registered as `PreToolUse` with matcher `Edit|Write` and `"command": "\"$CLAUDE_PROJECT_DIR\"/.claude/hooks/protect-files.sh"`. Caveat from the docs: Claude can still change those files via Bash, so add `Edit(...)` deny rules or use sandboxing.
**Re-inject context after compaction:** `SessionStart` with matcher `compact`, running `echo 'Reminder: use Bun, not npm. ...'`.
**Notification** (macOS): `Notification` with matcher `""` running `osascript -e 'display notification ...'`.
**Agent hook verifying tests before Stop:**
```json
{ "hooks": { "Stop": [ { "hooks": [ { "type": "agent", "prompt": "Verify that all unit tests pass. Run the test suite and check the results. $ARGUMENTS", "timeout": 120 } ] } ] } }
```
**Async**: `"async": true` (command only) runs in the background. It can't block; its output is delivered on the next turn. `asyncRewake` wakes Claude on exit 2.

### Security caveats (docs)
- "Command hooks execute shell commands with your full user permissions. They can modify, delete, or access any files your user account can access. Review and test all hook commands before adding them."
- **Workspace trust**: in interactive mode, settings-file hooks (even your own `~/.claude/settings.json`) are held back until you accept the trust dialog. **In `-p`/SDK the folder counts as trusted, so a repository's committed `.claude/settings.json` hooks run.** Before scripting `claude -p` over an unknown repo, review `.claude/`, use `--bare`, or pass `--settings '{"disableAllHooks": true}'`.
- Project subagent frontmatter hooks need explicit trust of the agent file's folder (stricter rule; `-p` doesn't count).
- Best practices: validate and sanitize input, quote `"$VAR"`, block `..` path traversal, use absolute paths, skip `.env`/`.git/`/keys.
- `/hooks` = read-only browser showing each hook's source. Debug with `claude --debug`.

Sources: https://code.claude.com/docs/en/hooks.md, https://code.claude.com/docs/en/hooks-guide.md, https://code.claude.com/docs/en/sub-agents.md

---

## 5. MCP (Model Context Protocol)

### Adding servers (`claude mcp add`)
```bash
# HTTP (recommended for remote)
claude mcp add --transport http <name> <url>
claude mcp add --transport http notion https://mcp.notion.com/mcp
claude mcp add --transport http secure-api https://api.example.com/mcp \
  --header "Authorization: Bearer your-token"

# SSE (DEPRECATED, "Use HTTP servers instead, where available")
claude mcp add --transport sse asana https://mcp.asana.com/sse

# Local stdio: everything after `--` is the server command
claude mcp add [options] <name> -- <command> [args...]
claude mcp add --env AIRTABLE_API_KEY=YOUR_KEY --transport stdio airtable \
  -- npx -y airtable-mcp-server

# WebSocket: JSON only
claude mcp add-json events-server '{"type":"ws","url":"wss://mcp.example.com/socket","headers":{"Authorization":"Bearer YOUR_TOKEN"}}'

claude mcp list | claude mcp get <name> | claude mcp remove <name>   # and /mcp in-session
```
- Since v2.1.265, `--transport http` falls back to SSE automatically.
- `type: "streamable-http"` is accepted as an alias for `http`. A JSON entry with `url` but no `type` is an error (it's read as stdio).
- Stdio servers get `CLAUDE_PROJECT_DIR` in their environment.
- Other subcommands: `claude mcp add-json`, `claude mcp reset-project-choices`, `claude mcp logout <name>`, plus importing from Claude Desktop.

### Scopes
| Scope | Loads in | Shared | Stored in |
|-|-|-|-|
| Local (default) | Current project only | No | `~/.claude.json` (under `projects.<path>.mcpServers`) |
| Project | Current project | Yes, via VCS | `.mcp.json` in project root |
| User | All your projects | No | `~/.claude.json` |

Flag: `--scope local|project|user`. Precedence: Local > Project > User > Plugin-provided > claude.ai connectors (the whole entry from the winning source is used; no field merging). Managed `managedMcpServers` ranks above all. Project `.mcp.json` servers require an approval prompt in interactive sessions, but are **loaded without asking in `-p`/SDK**. Block them with `disabledMcpjsonServers` or `--strict-mcp-config`.
`.mcp.json` supports `${VAR}` and `${VAR:-default}` in `command`, `args`, `env`, `url`, `headers`.
```json
{ "mcpServers": { "shared-server": { "type": "http", "url": "https://example.com/mcp" } } }
```
Note: MCP "local scope" (`~/.claude.json`) is different from `.claude/settings.local.json`.

### Tool naming
`mcp__<server>__<tool>`, for example `mcp__github__search_repositories`. Plugin servers: `mcp__plugin_<plugin>_<server>__<tool>`; shown in `/mcp` as `plugin:<plugin>:<server>`. Use these names in permission rules and hook matchers.

### Context cost: tool search / deferred loading
"Tool search keeps MCP context usage low by deferring tool definitions until Claude needs them. Only tool names and server instructions load at session start, so adding more MCP servers has minimal impact on your context window." **On by default** (since Opus 4 / Sonnet 4 / Haiku 4.5 and later models). Claude discovers full schemas through the `ToolSearch` tool.

| `ENABLE_TOOL_SEARCH` | Behavior |
|:-|:-|
| (unset) / `true` | All MCP tools deferred, loaded on demand |
| `auto` | Load upfront while definitions total <10% of the context window; defer above that |
| `auto:N` | Custom threshold percentage |
| `false` | All MCP tools loaded upfront |

- `"alwaysLoad": true` on a server entry exempts it from deferral (tools always in context; startup waits up to 5s). `"alwaysLoad": false` forces deferral. Server authors can set `_meta["anthropic/alwaysLoad"]` per tool.
- Description limits: 4,096 chars for server instructions and upfront tools; 16,384 for deferred tools (`CLAUDE_CODE_MAX_MCP_DESCRIPTION_LENGTH`).
- Denying `ToolSearch` makes all tools load upfront.
- Check per-tool token cost with `/context all`. Tools show as `(deferred)`.

### Output limits
- Warning at **10,000 tokens** of MCP tool output; default max **25,000 tokens** (`MAX_MCP_OUTPUT_TOKENS`).
- Over the limit (or >50,000 chars for text), the result is saved to a file in the session's `tool-results` directory and the conversation gets the path.
- Per-tool override: `_meta["anthropic/maxResultSizeChars"]` up to 500,000.
- HTTP/SSE responses over 16 MiB fail. Error text over ~11,000 chars keeps only the first and last 5,000.

### Resources via @-mentions (user-triggered)
"Type `@` in your prompt to see available resources from all connected MCP servers." Format: `@server:protocol://resource/path`, for example `Can you analyze @github:issue://123 and suggest a fix?`. "Resources are automatically fetched and included as attachments when referenced." Claude also gets tools to list and read resources. In `claude -p`, a resource mention stays plain text.

### Prompts as slash commands (user-triggered)
"MCP servers can expose prompts that become available as commands." Listed as `/servername:promptname (MCP)`; `/mcp__servername__promptname` also works, for example `/mcp__github__pr_review 456` (args split on whitespace). "Prompt results are injected directly into the conversation." A server named `anthropic-skills` has its prompts hidden.

### Other
- Subagents can scope MCP servers via `mcpServers` frontmatter (inline servers connect only while the subagent runs).
- Plugin MCP servers start automatically when the plugin is enabled (`.mcp.json` at plugin root or inline in `plugin.json`).
- Claude Code can itself act as an MCP server (`claude mcp serve`, per the "Use Claude Code as an MCP server" section).

Source: https://code.claude.com/docs/en/mcp.md (plus features-overview for context cost)

---

## 6. Plugins & marketplaces

### What a plugin is
"A Claude Code plugin is a directory of skills, agents, hooks, MCP servers, or other components that Claude Code installs and loads as one unit." "Use a plugin when you want several skills, subagents, hooks, or MCP servers packaged as one unit."
**Context cost of an enabled plugin**: "for each skill, agent, and command that Claude can invoke on its own, the name and description are in Claude's context on every turn ... The full text of a skill or agent loads only when it's used." Its MCP servers follow tool search, and its hooks fire at their events. The official marketplace shows a **Context cost** estimate before install.

### Standard layout (manifest reference)
| Component | Default location | Notes |
| :- | :- | :- |
| Manifest | `.claude-plugin/plugin.json` | **Optional.** Only `name` is required in it |
| Skills | `skills/<name>/SKILL.md` | Or one `SKILL.md` at the plugin root |
| Commands | `commands/*.md` | "Prefer `skills/` for new plugins" |
| Agents | `agents/*.md` | Subfolders become part of the agent name |
| Hooks | `hooks/hooks.json` | Same shape as the settings `hooks` object (optional top-level `description`) |
| MCP servers | `.mcp.json` | Same shape as a project `.mcp.json` |
| LSP servers | `.lsp.json` | Code intelligence; maps server name → `{command, args, extensionToLanguage}` |
| Output styles | `output-styles/` | |
| Workflows | `workflows/*.js` | Dynamic workflows |
| Themes | `themes/` | experimental |
| Monitors | `monitors/monitors.json` | experimental |
| Executables | `bin/` | On the Bash tool's `PATH` while enabled |

```text
deploy-tools/
├── .claude-plugin/
│   └── plugin.json
├── skills/deploy/SKILL.md
├── commands/status.md
├── agents/reviewer.md
├── hooks/hooks.json
├── monitors/monitors.json
├── output-styles/terse.md
├── themes/dracula.json
├── workflows/release-audit.js
├── bin/deploy-tool
├── scripts/format.sh
├── .mcp.json
└── .lsp.json
```
- Put everything **except** `plugin.json` at the plugin root, not inside `.claude-plugin/`.
- A `CLAUDE.md` at the plugin root is **not loaded** ("To include instructions ... put them in a skill"); `claude plugin validate` warns about it.
- Plugin agents can't use `hooks`, `mcpServers`, `permissionMode`, or `initialPrompt`; ship hooks and MCP servers as plugin components instead.

### plugin.json fields
`name` (required, kebab-case, the namespace for every component), `displayName`, `version` (pins users to that version until you change it), `description`, `author` {name, email, url}, `homepage`, `repository`, `license`, `keywords`, `metadata`, `defaultEnabled` (default true), `engines` ({"claude-code": ">=..."}), `dependencies`, `network`, `userConfig` (prompted values, `sensitive: true`), `channels`, plus component paths: `skills` (adds to the default scan), `commands`/`agents`/`outputStyles`/`workflows` (replace the default scan), `hooks`/`mcpServers`/`lspServers` (load together with the default files), and `experimental.{themes,monitors,evals}`.
Example from docs (excerpt):
```json
{
  "name": "deploy-tools",
  "version": "1.2.0",
  "description": "Deployment commands, a review agent, and a status monitor",
  "author": { "name": "Example Team" },
  "commands": { "about": { "content": "Explain what the deploy-tools plugin provides.", "description": "Describe this plugin" } },
  "mcpServers": { "deploy-api": { "command": "node", "args": ["${CLAUDE_PLUGIN_ROOT}/server.js"] } },
  "userConfig": { "api_token": { "type": "string", "title": "API token", "description": "Token for the deployment API", "sensitive": true } }
}
```
Path variables: `${CLAUDE_PLUGIN_ROOT}` (install dir; changes on update, so don't store state there), `${CLAUDE_PLUGIN_DATA}` (`~/.claude/plugins/data/<id>/`, survives updates), `${CLAUDE_PROJECT_DIR}`.

### Namespacing
- Skills: `/<plugin>:<skill-dir>`, for example `my-plugin/skills/review/SKILL.md` → `/my-plugin:review` (frontmatter `name` replaces the last segment). The bare `/fancy` also works if no other command uses it. "Plugin skills are namespaced (like `/my-plugin:review`) so multiple plugins can coexist."
- Commands: `commands/db/migrate.md` → `/my-plugin:db:migrate`.
- Agents: `my-plugin:security-reviewer` → `@agent-my-plugin:security-reviewer`, `claude --agent my-plugin:security-reviewer`.
- MCP: `plugin:my-plugin:db` in `/mcp`; tools `mcp__plugin_my-plugin_db__query`.

### Develop and validate
`claude --plugin-dir ./my-plugin` loads a plugin without a marketplace. `claude plugin validate .` checks it. `/reload-plugins` applies changes. `claude plugin details <name>` shows the component inventory.

### Marketplaces: `.claude-plugin/marketplace.json`
"A marketplace is a repository or directory with a `.claude-plugin/marketplace.json` file that lists plugins and where to fetch each one. It's a catalog, not a hosted store." Required: `name`, `owner`, `plugins` (each entry needs `name` + `source`).
```json
{
  "name": "my-marketplace",
  "description": "Plugins for my team",
  "owner": { "name": "Your Name" },
  "plugins": [
    {
      "name": "my-first-plugin",
      "source": "./plugins/my-first-plugin",
      "description": "A greeting plugin to learn the basics"
    }
  ]
}
```
Plugin `source` types: relative path (from the marketplace root, no `..`), `{ "source": "github", "repo": "org/repo" }`, `{ "source": "git-subdir", "url": "org/monorepo", "path": "tools/x" }`, `url`, `archive`, `npm`, `command`. Keep the entry `name` the same as the `plugin.json` `name`. Relative paths fail when the marketplace is added by bare `marketplace.json` URL.

### Adding marketplaces and installing
```text
/plugin marketplace add anthropics/claude-plugins-official      # GitHub owner/repo (#ref to pin)
/plugin marketplace add https://gitlab.example.com/team/plugins.git
/plugin marketplace add ./my-marketplace                        # local dir (start with ./)
/plugin marketplace add https://plugins.example.com/marketplace.json
/plugin install my-first-plugin@my-marketplace                  # <entry-name>@<marketplace-name>
/plugin install deploy-helper --marketplace your-org/plugins    # add + install in one (v2.1.275+)
```
Shell equivalents: `claude plugin marketplace add ...`, `claude plugin install <p>@<m> [--scope user|project|local]`, `claude plugin enable|disable|uninstall`, `claude plugin list`, `claude plugin validate`. `/plugin market` is short for `/plugin marketplace`.
- The official marketplace (`claude-plugins-official`) is added automatically on the first interactive session. The community marketplace is not.
- Install scopes: **user** (`enabledPlugins` in `~/.claude/settings.json`), **project** (`.claude/settings.json`, committed; each collaborator still installs once), **local** (`.claude/settings.local.json`). Local overrides project, which overrides user.
- Removing a marketplace uninstalls its plugins.

### Team distribution via settings
Per-repository (in `.claude/settings.json`, applied only in trusted folders):
```json
{
  "extraKnownMarketplaces": {
    "your-marketplace": {
      "source": { "source": "github", "repo": "your-org/your-marketplace" },
      "autoUpdate": true
    }
  },
  "enabledPlugins": {
    "code-formatter@your-marketplace": true,
    "deploy-helper@your-marketplace": true
  }
}
```
- Shortcut: `claude plugin marketplace add your-org/your-marketplace --scope project`, then commit the `.claude/settings.json` it writes.
- In a repo, "Setting `enabledPlugins` ... doesn't install the plugin" (each contributor runs `claude plugin install <name>@<marketplace> --scope project`). In **managed settings**, the same keys auto-register the marketplace and install the plugins on the user's next session; users can't disable them. Setting `false` in managed `enabledPlugins` blocks a plugin.
- Org controls: `strictKnownMarketplaces` (allowlist), `blockedMarketplaces`, `allowManagedHooksOnly`, `strictPluginOnlyCustomization`.
- Security: "Whatever the tier, a plugin you install can run code with your user privileges." Tiers: official, community, third-party.

### Newer/changed items noticed
- "Mods": plugins with a JS hooks module (`modules` key in `hooks/hooks.json`) that can draw UI panes and add commands.
- Plugin dependencies (`dependencies` with semver ranges), `claude plugin eval`, LSP code-intelligence plugins, monitors, themes, workflows, and `bin/` executables are all plugin component types now.

Sources: https://code.claude.com/docs/en/plugins/overview.md, https://code.claude.com/docs/en/plugins/components.md, https://code.claude.com/docs/en/plugins/manifest-reference.md (fetched via /docs/en/plugins-reference.md), https://code.claude.com/docs/en/plugins/create-marketplace.md, https://code.claude.com/docs/en/plugins/install.md, https://code.claude.com/docs/en/plugins/host-marketplace.md, https://code.claude.com/docs/en/plugins/org.md

---

## 7. Deprecated / changed (checklist for the course)
1. **Custom commands merged into skills**: `.claude/commands/*.md` still works, but skills are preferred. A skill beats a command of the same name. Commands are model-invocable by default.
2. **`/agents`**: no longer an interactive wizard (v2.1.198+); it prints a reminder to ask Claude or edit `.claude/agents/` directly.
3. **Task tool → Agent tool** (v2.1.63). `Task(...)` still works as an alias in permission rules.
4. **SSE MCP transport deprecated**; use HTTP. `--transport http` auto-falls back to SSE (v2.1.265+).
5. **PreToolUse top-level `decision`/`reason` deprecated**; use `hookSpecificOutput.permissionDecision` (`approve`→`allow`, `block`→`deny`).
6. **Subagents default to background** and **fork mode is on by default** (v2.1.302). Set `CLAUDE_CODE_FORK_SUBAGENT=0` to let Claude wait for results.
7. **`context: fork` is not a conversation fork**: it starts a fresh subagent with the skill as its prompt.
8. **`$N` arguments are 0-based** (`$0` = first). Older material often shows `$1` as the first argument.
9. **`/hooks` is a read-only viewer**; edit settings JSON to change hooks.
10. **Tool search on by default**, so MCP tool schemas are deferred.
11. **Agent hooks (`type: "agent"`) are experimental.**
12. Hook types now include `http` and `mcp_tool` besides `command`/`prompt`/`agent`. The event list has grown to 33 events.

---

## Source URLs
- https://code.claude.com/docs/llms.txt
- https://code.claude.com/docs/en/features-overview.md
- https://code.claude.com/docs/en/context-window.md
- https://code.claude.com/docs/en/skills.md
- https://code.claude.com/docs/en/slash-commands.md (serves the skills page)
- https://code.claude.com/docs/en/commands.md
- https://code.claude.com/docs/en/sub-agents.md
- https://code.claude.com/docs/en/hooks.md
- https://code.claude.com/docs/en/hooks-guide.md
- https://code.claude.com/docs/en/mcp.md
- https://code.claude.com/docs/en/plugins/overview.md
- https://code.claude.com/docs/en/plugins/components.md
- https://code.claude.com/docs/en/plugins/manifest-reference.md (fetched as https://code.claude.com/docs/en/plugins-reference.md)
- https://code.claude.com/docs/en/plugins/create-marketplace.md
- https://code.claude.com/docs/en/plugins/install.md
- https://code.claude.com/docs/en/plugins/host-marketplace.md
- https://code.claude.com/docs/en/plugins/org.md
- https://agentskills.io/specification.md
- https://docs.anthropic.com/en/docs/claude-code/hooks (checked: 301 redirect to code.claude.com)
