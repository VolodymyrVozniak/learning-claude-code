# 03 — How Claude Code works, context, worktrees, headless, CI, Agent SDK, communities

Research date: 2026-11-21. All facts below come from pages fetched on that date. The official docs now live at **https://code.claude.com/docs/en/** (index: https://code.claude.com/docs/llms.txt). Old `docs.anthropic.com/en/docs/claude-code/*` URLs redirect there (verified: `/claude-code/overview` -> `code.claude.com/docs/en/overview`, `/claude-code/sdk` -> `code.claude.com/docs/en/agent-sdk/overview`). Each page also serves as raw markdown if you append `.md`.

> Heads-up for the course: these docs move fast and quote version numbers in the 2.1.2xx–2.1.3xx range. Several "classic" tips are now officially retired (see 1.9). Re-check before you record.

---

## 1. How Claude Code works

### 1.1 The agentic loop
- There are three blended phases: **gather context -> take action -> verify results**, repeated until the task is done. The user can interrupt at any point.
- There are two components: **models** (reasoning) and **tools** (acting). "Claude Code is the layer around the model that provides the tools and manages the context the model sees. This surrounding layer is what the term agentic harness refers to."
- Example: on "fix the failing tests" Claude runs the tests, reads the errors, searches for the source, reads it, edits, and reruns the tests.
- Tool categories: File operations, Search, Execution, Web, Code intelligence (code intelligence requires code-intelligence plugins / LSP).
- What Claude can access: your project directory (plus other paths with permission), your terminal, your git state (branch, uncommitted changes, recent commits), CLAUDE.md (or AGENTS.md in its place), auto memory (the first 200 lines or 25KB of MEMORY.md load at start), and configured extensions (MCP, skills, subagents, Chrome).
- Environments: Local, Cloud (Anthropic-managed VMs or self-hosted), Remote Control. Interfaces: terminal, desktop, IDE, claude.ai/code, Slack, CI/CD. The loop is identical across all of them.
- Steering:
  - `Esc` stops Claude immediately.
  - Typing a message while Claude works queues it, and Claude reads it after the current tool calls finish, within the same turn.
- Doc framing: "Delegate, don't dictate."
- Built-in helpers: `/init` (starter CLAUDE.md), `/doctor` (setup checkup).
- Permission modes (cycle with `Shift+Tab`): **Auto** (a classifier reviews actions; the default starting mode for interactive terminal/VS Code sessions on v2.1.283+), **Manual**, **Accept edits**, **Plan**.
- Agent SDK framing of the same loop: receive prompt (SDK yields `SystemMessage` subtype `init`) -> evaluate/respond (`AssistantMessage`) -> execute tools -> repeat until a response has no tool calls -> `ResultMessage` (final text, usage, cost, session_id).

Sources: https://code.claude.com/docs/en/how-claude-code-works , https://code.claude.com/docs/en/agent-sdk/agent-loop

### 1.2 Built-in tools (exact names from the Tools reference)
These names are the strings you use in permission rules, subagent `tools:` lists, and hook matchers. "Perm" means it prompts in Manual mode.

| Tool | Notes | Perm |
|---|---|---|
| `Agent` | Spawns a subagent with its own context window (this was the "Task" tool in older docs/rules) | No |
| `AskUserQuestion` | Multiple-choice clarifying questions | No |
| `Bash` | Shell; a built-in set of read-only commands runs without prompting | Yes |
| `Edit` / `Write` / `NotebookEdit` | Targeted edit / create-overwrite / Jupyter cells | Yes |
| `Read` | Read files | No |
| `Glob` / `Grep` | **Absent by default on macOS, Linux, WSL.** Claude uses embedded `bfs`/`ugrep` via Bash `find`/`grep` instead. They come back if named in `--tools`/`--allowedTools`, if Bash is removed, or if a subagent lists them without Bash. Grep is ripgrep-based and respects .gitignore. Glob doesn't respect .gitignore by default and caps at 100 results | No |
| `WebFetch` / `WebSearch` | Web | Yes |
| `EnterPlanMode` / `ExitPlanMode` | Plan mode | No / Yes |
| `EnterWorktree` / `ExitWorktree` | Git worktree isolation (see section 2) | Some |
| `Skill` | Runs a skill. Skills don't add new tool entries | Some |
| `TaskCreate/TaskGet/TaskList/TaskUpdate` | Task list. **Default only on Opus 4.7, Sonnet 4.6, Haiku 4.5 and earlier.** Opt in with `CLAUDE_CODE_ENABLE_TODO_TOOLS=1` or by naming them in `--allowedTools`/`--tools` | No |
| `TodoWrite` | **Disabled by default** in favor of the Task* tools. Re-enable with `CLAUDE_CODE_ENABLE_TASKS=0` | No |
| `TaskStop` | Stop a background task or agent | No |
| `TaskOutput` | **Removed in v2.1.277.** Claude now `Read`s the background task's output file | – |
| `ToolSearch` | Loads deferred tools (MCP tool search) | No |
| `Monitor` | Background command / WebSocket whose output lines stream back as events | Yes |
| `LSP` | Code intelligence | No |
| `CronCreate/CronDelete/CronList`, `ScheduleWakeup` | Session-scoped scheduling, `/loop` | No |
| `SendMessage`, `ListAgents` | Agent teams / cross-session messaging | No |
| `Workflow` | Dynamic workflows that orchestrate many subagents | Yes |
| `PowerShell`, `ListMcpResourcesTool`, `ReadMcpResourceTool`, `WaitForMcpServers`, `PushNotification`, `SendUserFile`, `Artifact`, `RemoteTrigger`, `ReportFindings`, `SendFeedback`, `EndConversation`, `SubagentHandback`, plugin/skill search tools | Situational | – |

Permission rule examples from the same page: `Bash(npm run *)`, `Read(~/secrets/**)`, `Edit(/src/**)`, `Skill(deploy *)`, `Agent(Explore)`, `WebFetch(domain:example.com)`, `WebSearch`.

Source: https://code.claude.com/docs/en/tools-reference

### 1.3 What's in the context window
**Before you type** (illustrative token counts from the docs):

| Item | Example tokens |
|---|---|
| System prompt | 4,200 |
| Auto memory (`MEMORY.md`) | 680 |
| Environment info | 280 |
| MCP tool **names** (schemas are deferred via tool search) | 120 |
| Skill **descriptions** | 450 |
| `~/.claude/CLAUDE.md` | 320 |
| Project CLAUDE.md | 1,800 |

Optional extras at startup: output style, `--append-system-prompt` text, AGENTS.md in place of CLAUDE.md, and a git status snapshot.

**As Claude works:**
- Every file read adds to context.
- Path-scoped rules (`.claude/rules` with `paths:`) and nested CLAUDE.md load on demand when matching files are touched.
- Hook output (e.g. PostToolUse) adds context.
- A subagent's reads stay in *its* window. Only its summary plus a metadata trailer come back.

**Context Claude Code adds by itself** ("system reminders"): CLAUDE.md, output-style instructions, notes that an edited file changed on disk, commit/PR attribution lines.
- `attribution` setting changes the attribution lines.
- `includeGitInstructions: false` removes the built-in git instructions.

**Skills:** only descriptions load at start, and the full body loads on use. `disable-model-invocation: true` keeps the description out of context entirely. `skillOverrides` does the same for skills you didn't write.

**MCP:** "MCP tool definitions are deferred by default and loaded on demand via tool search, so only tool names and server instructions consume context."

Sources: https://code.claude.com/docs/en/context-window , https://code.claude.com/docs/en/how-claude-code-works

### 1.4 /context, /compact, /clear, auto-compaction
- **`/context [all]`**: colored grid of current usage with optimization suggestions. Shows which CLAUDE.md and auto-memory files loaded and warns if you're over the limit. `/memory` edits those files. Best practices: run `/context all` to confirm CLAUDE.md loaded.
- **`/compact [instructions]`**: summarizes the conversation. Example: `/compact focus on the API changes`.
  - You can also add a **"Compact Instructions"** section to CLAUDE.md. The SDK docs say the header is free-form because the compactor "matches on intent".
  - Cost note: on a long session `/compact` is itself a big request.
- **`/clear [name]`**: new conversation with empty context. A name labels the old one in the `/resume` picker, e.g. `/clear oauth-migration`. You can recover it with `/resume`, or in the same process via the rewind menu entry `/resume <id> (previous session)`.
- **`/autocompact [auto|<tokens>]`**: sets how full the window gets before auto-compaction, e.g. `/autocompact 500k`.
- **Auto-compaction:**
  - Runs automatically as you approach the limit.
  - If one huge file/output refills context after every summary, it stops after a few attempts with a "thrashing" error.
  - With the 1-hour (subscription) cache, an idle session past about 200K tokens is compacted shortly before the cache expires ("idle compaction").
- **1M-token context:** supported on Fable models, Sonnet 5+, Haiku 5.5, Opus 4.6+, and Sonnet 4.6 (`[1m]` variants).
- **What survives compaction:**
  - System prompt and output style still apply.
  - Project-root CLAUDE.md and unscoped rules: re-injected from disk.
  - Auto memory: re-injected.
  - Skill descriptions: rebuilt (v2.1.304+).
  - Plan-mode plan: re-injected.
  - Git status snapshot: refreshed.
  - Path-scoped rules and nested CLAUDE.md: reload on demand only. **They are summarized away**, so to make a rule persist, drop the `paths:` frontmatter or move it to the root CLAUDE.md.
  - Up to **5 most-recently-modified files** that were read or edited are re-read. Files over 5,000 tokens come back as a "Referenced file" path only.
  - Invoked skill bodies: re-injected, capped at 5,000 tokens per skill and 25,000 total, oldest dropped first. Put the important parts at the top of SKILL.md.
  - Hook-added context: summarized.
  - `SessionStart` hooks matching `compact` re-run.
  - Background commands/subagents keep running.
- **SDK equivalents:** a `compact_boundary` system message, a `PreCompact` hook (`trigger`: manual|auto), and sending `/compact` as a prompt.

Sources: https://code.claude.com/docs/en/context-window , https://code.claude.com/docs/en/commands , https://code.claude.com/docs/en/how-claude-code-works , https://code.claude.com/docs/en/agent-sdk/agent-loop

### 1.5 Checkpoints and /rewind
- Before each prompt that starts a turn, Claude Code snapshots the files its edit tools touch.
- It keeps snapshots for the last 100 checkpoints. Snapshots are saved with the session, so they work after resume. They are swept after about 30 days (`cleanupPeriodDays`).
- **Open the menu:** `/rewind` (aliases `/checkpoint`, `/undo`), or `Esc Esc` on an empty prompt.
- **Actions:**
  - Restore code and conversation
  - Restore conversation
  - Restore code
  - Summarize from here
  - Summarize up to here (a targeted compaction; you can type "add context" guidance)
  - Never mind
- **Limitations:**
  - Files changed *only* by Bash aren't tracked. Once Claude has edited a file with its tools, later Bash changes to it are tracked.
  - Subagent edits are generally not restored, except a foreground `context: fork` skill.
  - External or concurrent-session edits aren't tracked.
  - Messages sent mid-turn are marked "No code restore".
  - Symlinks and hard links are skipped (warning `Restored the code, but skipped N files`).
  - Remote side effects (DB, deploys) can't be undone.
  - "Not a replacement for version control."
- To branch instead of rewinding: `/branch` or `claude --continue --fork-session`.

Source: https://code.claude.com/docs/en/checkpointing

### 1.6 Sessions: resume, continue, fork
- Transcripts are plaintext JSONL under `~/.claude/projects/`. Each new session starts with a fresh context.

| Command | Effect |
|---|---|
| `claude --continue` / `-c` | Most recent session in current dir (skips `-p`/SDK/`/loop` sessions unless you also use `-p`) |
| `claude --resume` / `-r` | Session picker |
| `claude --resume <name\|session-id\|/abs/path.jsonl>` | Direct resume |
| `claude --from-pr <number\|url>` | Picker filtered to sessions linked to that PR |
| `/resume` | Switch from inside a session |
| `--fork-session` (with -c/-r) or `/branch [name]` | Copy history into a new session ID; original untouched. `/fork` runs the copy as a background session |
| `/rename <name>` | Name it so `claude --resume <name>` works later |
| `--session-id <uuid>` | Choose the ID |
| `--no-session-persistence` | (-p only) don't save |

- **Restored on resume:** history (from the last compaction summary onward), model, `--agent`, permission mode (terminal resumes without `-p`), active `/goal`, session-scheduled tasks.
- **NOT restored, pass again:** `--mcp-config`, `--plugin-dir`, `--add-dir`, `--settings`, `--fallback-model`, `--tools/--allowedTools/--disallowedTools`.
- `/btw <question>` asks a side question without adding it to history.

Sources: https://code.claude.com/docs/en/sessions , https://code.claude.com/docs/en/cli-reference , https://code.claude.com/docs/en/best-practices

### 1.7 Official best-practices page (current version) — key points
The page is organized around four failure modes:
1. **Tell Claude what it can't see.** Only write down what isn't discoverable from the repo. Test: "Could it find this by reading the code? Would it actually go and look? If both are yes, leave it out."
2. **Give Claude a check to run.** Tests, a typecheck, a `Stop` hook, a review against SPEC.md. `/code-review` reviews in a fresh subagent.
3. **Enforce the rules that can't have exceptions.** Use hooks, deny rules, sandbox, or managed settings, not prompt emphasis.
4. **Change a default.** Permission mode, model/effort, subagent cost.

**Deterministic vs non-deterministic.**
- Non-deterministic: prompt, CLAUDE.md, skills. Claude decides.
- Deterministic: hooks, deny rules, managed settings. The harness enforces.
- "If you keep adding emphasis to a CLAUDE.md line and Claude still misses it, that's a sign the line belongs in a hook."

**Specific prompts.**
- Instead of "fix the login bug", write: "users report login fails after the session times out. look at token refresh in src/auth/, write a failing test that reproduces it, then fix it".
- Pass things in directly: `@file`, pasted images, or piped input like `cat error.log | claude -p "what's going on here"`.
- `be ambitious` is a useful scope phrase.

**Brainstorm first.** "Interview me until you could write the spec, then write it to SPEC.md." Then start a *fresh* session to build from it.

**Keep CLAUDE.md short.** Put team procedures in skills (lighter on context). Scope rules with `paths:`.

**Steer the session.** "Watch the first minute, press `Esc` the moment Claude drifts, and after two failed corrections run `/clear` and write a better prompt instead of a third."

**Keep cost and context down.**
- `/usage` gives a breakdown by skill, subagent, plugin, and MCP.
- `/clear` between unrelated tasks.
- `/compact` with a focus.
- Watch background work (`/loop`, `/goal`, subagents).
- Prompt cache lasts about 1h on a subscription vs 5 min on an API key or cloud provider.

**Subagents cost tokens.**
- Use `model: haiku` for simple jobs.
- Ask for short summaries.
- Use read-only reviewers via `tools: Read, Grep, Glob`.

**Effort.** Effort, not "think hard", is the control. Opus 5.5 / Sonnet 5.5 / Haiku 5.5 / Fable 5.2 default to `medium`. `ultrathink` still requests deeper reasoning for a single turn.

Source: https://code.claude.com/docs/en/best-practices

### 1.8 Anthropic engineering posts
- **"Claude Code best practices"** (`anthropic.com/engineering/claude-code-best-practices`) **now redirects to the docs page** https://code.claude.com/docs/en/best-practices. Treat the docs page as the canonical, updated version.
- **"Effective context engineering for AI agents"** (published Sep 29, 2025; now served at anthropic.com/research/...):
  - Context engineering means curating "the smallest possible set of high-signal tokens that maximize the likelihood of some desired outcome."
  - **Context rot**: recall degrades as tokens grow. The model has an "attention budget" (n² pairwise attention).
  - System prompts at "the right altitude", between brittle if-else and vague guidance.
  - Minimal, non-overlapping tools. Canonical few-shot examples rather than lists of edge cases.
  - **Just-in-time retrieval**: keep identifiers (paths, queries) and load data with tools. "Claude Code is an agent that employs this hybrid model: CLAUDE.md files are naively dropped into context up front, while primitives like glob and grep allow it to navigate its environment and retrieve files just-in-time."
  - **Long-horizon techniques**:
    - Compaction: Claude Code summarizes, then continues with "the five most recently accessed files". Tool-result clearing is "the safest lightest touch" form.
    - Structured note-taking: to-do lists, NOTES.md, the memory tool.
    - Sub-agent architectures: subagents return condensed summaries, "often 1,000-2,000 tokens".
- **"Building agents with the Claude Agent SDK"** (Sep 29, 2025; now at claude.com/resources/articles/...):
  - Announces the rename: "we're renaming the Claude Code SDK to the Claude Agent SDK."
  - Loop: gather context -> take action -> verify work -> repeat.
  - Subagents serve parallelization and context isolation.
  - Compaction "is built on Claude Code's compact slash command."

Sources: https://www.anthropic.com/engineering/claude-code-best-practices (redirect), https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents (-> https://www.anthropic.com/research/effective-context-engineering-for-ai-agents), https://www.anthropic.com/engineering/building-agents-with-the-claude-agent-sdk (-> https://claude.com/resources/articles/building-agents-with-the-claude-agent-sdk)

### 1.9 DEPRECATED / CHANGED advice (official "What you can stop doing" table)
| Old advice | Current status |
|---|---|
| Context window is your main constraint, manage aggressively | 1M windows + auto compaction make running out rare. `/clear` between tasks is still worthwhile for focus and cost |
| IMPORTANT / ALL CAPS | Over-applies on current models. Use a hook/deny rule or shorten the file |
| Use subagents to protect your context | Still good for parallelism, noise isolation, and independent review, but they cost tokens |
| Delegate to a subagent for a better answer | Doesn't help. A *fresh reviewer* does |
| `think hard` / `think harder` | Just prompt text. Use effort. `ultrathink` still works per turn |
| "Keep going, don't be lazy" | Causes over-work. Give a check, use `/goal`, or use a Stop hook |
| Describe architecture/file layout in CLAUDE.md | Claude reads the repo. Only write what isn't there |

Other changes worth noting:
- Auto mode is the default starting mode.
- TodoWrite is off by default (Task* tools replace it, and they're default-off on newer models).
- Glob/Grep are off by default on Unix.
- TaskOutput was removed.
- The "Task" tool is now `Agent`.

Source: https://code.claude.com/docs/en/best-practices , https://code.claude.com/docs/en/tools-reference

---

## 2. Git worktrees with Claude Code

- **Flag:** `--worktree` / `-w [name]` creates `<repo>/.claude/worktrees/<name>/` on a new branch `worktree-<name>` and starts Claude there. Without a name, Claude generates one (e.g. `bright-running-fox`). Rerun with another name in another terminal to get a parallel session.
  ```bash
  claude --worktree feature-auth
  claude -w feature-auth --tmux        # tmux session (iTerm2 native panes if available; --tmux=classic)
  claude --worktree "#1234"            # branch from PR/MR (also GitHub PR URL or GitLab MR URL) -> .claude/worktrees/pr-1234
  ```
- Interactive `--worktree` requires workspace trust (run `claude` once in the dir). `claude -p --worktree` skips the trust check. The repo needs at least one commit.
- Tip from the docs: add `.claude/worktrees/` to `.gitignore`.
- **EnterWorktree tool:**
  - Ask Claude to "work in a worktree" mid-session and it creates one. It can also switch into an existing worktree via `path`.
  - Paths outside `.claude/worktrees/` prompt for approval. Only `bypassPermissions` skips that prompt (since v2.1.206).
  - `ExitWorktree` returns to the original directory.
  - Both tools are removed when `permissions.blockWritesOutsideWorkingDirectories` is on.
- **Hooks in worktrees:** `${CLAUDE_PROJECT_DIR}` stays at the original root, while the hook's input JSON `cwd` follows the worktree.
- **Isolation enforcement** (session started with `--worktree` without `--tmux`, or moved via EnterWorktree). Claude Code blocks:
  - Edit/Write/NotebookEdit into the main checkout.
  - Bash/Monitor commands whose cwd is the main checkout.
  - Git redirects (`git -C`, `--git-dir`, `GIT_DIR`, cd+git).
  - Unverifiable command shapes.
  - It does *not* block `cp` or shell redirects into the main checkout.
- **Subagents in worktrees:** ask "use worktrees for your agents", or set it in frontmatter:
  ```markdown
  ---
  name: refactorer
  description: Applies mechanical refactors across many files
  isolation: worktree
  ---
  ```
  The temporary worktree is auto-removed if there are no changes.
- **Base branch:** `worktree.baseRef`. `"fresh"` (default) uses the remote default branch (fetches if stale more than 24h, 5s cap). `"head"` uses current local HEAD. It can't be a branch name; use `git worktree add` for that.
- **`.worktreeinclude`** (gitignore syntax, repo root) copies gitignored files such as `.env`, `.env.local`, `config/secrets.json` into every worktree Claude creates. It copies rather than links, so don't include `node_modules`. Use the `worktree.symlinkDirectories` setting or put the install command in CLAUDE.md instead.
- **Shared with the main checkout:**
  - The `.git` dir.
  - Project-scope plugins.
  - "don't ask again" Bash approvals, which are saved to the main checkout's `.claude/settings.local.json`.
  - Untracked `.claude/skills|agents|commands`, which are read through from the main checkout if the worktree lacks them.
- **Cleanup on exit (interactive):**
  - Clean + unnamed: worktree and branch are removed automatically.
  - Named, or has changes/commits: Claude prompts to keep or remove. To return, use the printed `claude --worktree <name> --resume`.
  - Another session is in the worktree: it's kept.
  - `-p` runs: **no cleanup**. Do it yourself:
    ```bash
    git worktree list
    git worktree unlock <path>    # if locked
    git worktree remove <path>    # --force if uncommitted/untracked
    ```
  - Subagent and background-session worktrees: a periodic sweep removes them after `cleanupPeriodDays` if they hold no work. Claude holds a `git worktree lock` while an agent runs.
- **Resume:** resuming a session that ended inside its worktree returns it there (interactive, `-p`, and SDK; since v2.1.212 for `-p`). `--fork-session` starts in the launch dir.
- **Manual git alternative:**
  ```bash
  git worktree add ../project-feature-a -b feature-a
  git worktree add ../project-bugfix fix-issue-456
  cd ../project-feature-a && claude
  git worktree remove ../project-feature-a
  ```
- Non-git VCS: `WorktreeCreate` / `WorktreeRemove` hooks replace the git logic.
- **Related parallelism features:**
  - `/batch <instruction>` splits work into 5–30 units, each in its own worktree, and opens PRs.
  - `claude agents` (agent view, research preview) for background sessions.
  - `claude --bg --worktree`.
  - Desktop app parallel sessions.
  - Cross-session messaging.
  - Agent teams.
- Best-practices tip: a second session is "the easiest independent reviewer you can get".

Sources: https://code.claude.com/docs/en/worktrees , https://code.claude.com/docs/en/tools-reference#enterworktree-tool-behavior , https://code.claude.com/docs/en/common-workflows#run-parallel-sessions-with-worktrees , https://code.claude.com/docs/en/best-practices#run-sessions-in-parallel , https://code.claude.com/docs/en/cli-reference

---

## 3. Headless / programmatic mode (`claude -p`)

The docs now frame `claude -p` as "using the Agent SDK via the CLI".

```bash
claude -p "Find and fix the bug in auth.py" --allowedTools "Read,Edit,Bash"
claude -p "What does the auth module do?"
```

**Exit codes and stdin**
- 0 on success, non-zero on failure. Invalid flags print to stderr. In-run failures print as the result on stdout.
- SIGTERM exits with code 143.
- Piped stdin is capped at **10MB**.

**`--bare`** (recommended for scripts/CI; "will become the default for `-p` in a future release")
- Skips auto-discovery of hooks, skills, commands, subagents, plugins, MCP servers, auto memory, and CLAUDE.md.
- Uses no OAuth/keychain: needs `ANTHROPIC_API_KEY`, an `apiKeyHelper` via `--settings`, or cloud provider creds.
- Gives Bash, read, and edit tools only.
- No system reminders and no background tasks.
- Hooks don't run in bare mode, even ones passed via `--settings`.
- Load what you need explicitly: `--append-system-prompt[-file]`, `--settings`, `--mcp-config`, `--agents`, `--plugin-dir`.
- Security note: *without* `--bare`, `-p` runs the project's `.claude/settings.json` hooks and `.mcp.json` servers even in untrusted folders, with no trust dialog.

**Output formats**
- `--output-format text|json|stream-json`.
- JSON includes `result`, `session_id`, `total_cost_usd`, and a per-model cost breakdown.
- `--json-schema '<schema>'` puts the structured result in `structured_output`. Check the field is present.
  ```bash
  claude -p "Summarize this project" --output-format json | jq -r '.result'
  claude -p "Extract the main function names from auth.py" --output-format json \
    --json-schema '{"type":"object","properties":{"functions":{"type":"array","items":{"type":"string"}}},"required":["functions"]}' | jq '.structured_output'
  claude -p "Write a poem" --output-format stream-json --verbose --include-partial-messages | \
    jq -rj 'select(.type == "stream_event" and .event.delta.type? == "text_delta") | .event.delta.text'
  ```
- `stream-json` requires `--verbose`. The last line is a `result` message. Subagent messages carry `parent_tool_use_id`. Add `--forward-subagent-text` for subagent text and thinking.
- `--input-format text|stream-json` for streaming input.

**Piping**
```bash
cat build-error.txt | claude -p 'concisely explain the root cause of this build error' > output.txt
git log --oneline -20 | claude -p "summarize these recent commits"
```
package.json linter example:
```json
{ "scripts": { "lint:claude": "git diff main | claude -p \"you are a typo linter. for each typo in this diff, report filename:line on one line and the issue on the next. return nothing else.\"" } }
```

**Permissions**
- `--allowedTools "Bash,Read,Edit"` pre-approves tools, using permission-rule syntax: `Bash(git diff *)`. The space before `*` matters: `Bash(git diff*)` would also match `git diff-index`.
- In auto mode a bare `Bash` allow entry is dropped.
- `--tools "Bash,Edit,Read"` *restricts* the available built-ins (`""` = none, `"default"`).
- `--disallowedTools` sets deny rules. A bare name removes the tool.
- `--permission-mode default|manual|acceptEdits|plan|auto|dontAsk|bypassPermissions`. `dontAsk` denies anything that would prompt and is good for locked-down CI. `--dangerously-skip-permissions` = bypassPermissions.
- In a Manual-mode `-p` run, calls that need approval are denied unless a `PermissionRequest` hook or `--permission-prompt-tool mcp__server__tool` approves them.
- `--permission-prompts none` (v2.1.259+) handles unattended runs: it denies prompts, tells Claude not to retry, and removes AskUserQuestion. The persistent equivalent is the `permissions.denyInsteadOfPrompting` setting.
  ```bash
  claude -p "Update the dependency pins and run the tests" --permission-mode auto --permission-prompts none
  claude -p "Apply the lint fixes" --permission-mode acceptEdits
  claude -p "Look at my staged changes and create an appropriate commit" \
    --allowedTools "Bash(git diff *),Bash(git log *),Bash(git status *),Bash(git commit *)"
  ```

**Limits**
- `--max-turns N` (print mode; no default limit). Hitting it exits with an error (`error_max_turns`).
- `--max-budget-usd X` (print mode; a client-side estimate that includes subagents).

**System prompt**
- `--append-system-prompt "..."` / `--append-system-prompt-file` keep the default prompt.
- `--system-prompt` / `--system-prompt-file` replace it, which also drops the git status snapshot.
- `--system-prompt-snapshot off` (v2.1.257+) rebuilds the prompt on each request.
  ```bash
  gh pr diff "$1" | claude -p --append-system-prompt "You are a security engineer. Review for vulnerabilities." --output-format json
  ```

**Continue/resume**
```bash
claude -p "Review this codebase for performance issues"
claude -p "Now focus on the database queries" --continue
session_id=$(claude -p "Start a review" --output-format json | jq -r '.session_id')
claude -p "Continue that review" --resume "$session_id"
```

**Slash commands in -p**
- User-invoked skills and custom commands work: put `/skill-name` in the prompt.
- Terminal-only built-ins like `/login` don't.
- `/model sonnet`, `/config key=value`, and `/output-style <style>` take arguments.

**Background work at exit**
- `-p` waits for background subagents, commands, and Monitor watches, up to a 10-min idle cap (`CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS`).
- For long subagent commands, set `BASH_DEFAULT_TIMEOUT_MS`.

**Script fan-out example** (best practices page)
```bash
for file in $(cat files.txt); do
  claude --bare -p "Migrate $file to the new logger API and commit. Reply OK or FAIL." \
    --allowedTools "Read,Edit,Bash(git add *),Bash(git commit *)" \
    --permission-mode dontAsk \
    --max-turns 20
done
```
"Try it on three files first, see what goes wrong, fix the prompt, then run the rest."

**Five pre-flight questions for unattended runs**
1. What does done look like?
2. Can it check its own work?
3. What is it allowed to touch?
4. What stops it (`--max-turns`, `--max-budget-usd`)?
5. Where does the result go, and who signs off?

**Typical CI uses** (docs): CI jobs, git hooks, pre-commit, shell loops, linters/reviewers, build-failure explanation, scheduled reports.

**Scheduling options:** cloud scheduled tasks (formerly "routines"; `/schedule`, claude.ai/code/routines), desktop scheduled tasks, GitHub Actions cron, and `/loop` in-session.

Sources: https://code.claude.com/docs/en/headless , https://code.claude.com/docs/en/cli-reference , https://code.claude.com/docs/en/best-practices#let-claude-run-without-you , https://code.claude.com/docs/en/common-workflows

---

## 4. GitHub Actions / GitLab CI

### 4.1 GitHub Actions — `anthropics/claude-code-action@v1`
The action is built on the Agent SDK. Repo: https://github.com/anthropics/claude-code-action

**Quick setup:** run `/install-github-app` inside `claude`. It works only for github.com remotes and needs `gh auth login` and repo admin. Steps:
1. Install the Claude GitHub App (https://github.com/apps/claude).
2. Pick workflows: `@claude` mentions (`claude.yml`) and/or PR review (`claude-code-review.yml`).
3. Choose a credential: a subscription long-lived token, saved as the `CLAUDE_CODE_OAUTH_TOKEN` secret, or an API key, saved as `ANTHROPIC_API_KEY`.
4. Claude pushes a branch, and you merge the PR.

**Manual setup**
1. Install the app. The action needs Contents, Issues, and Pull requests read/write; the app also requests a broader shared permission set.
2. Add the `ANTHROPIC_API_KEY` secret (from Claude Console), or `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`; Pro/Max/Ultra/Team/Enterprise).
3. Copy `examples/claude.yml`.

**Org rollout and OIDC**
- Install the app org-wide, use an org secret (prefer an API key; an OAuth token is tied to one person), and use reusable workflows.
- Or use **workload identity federation** (no stored secret): `anthropic_federation_rule_id`, `anthropic_organization_id`, optional `anthropic_service_account_id` / `anthropic_workspace_id`, plus `id-token: write`.

**Modes**
- *Interactive*: no `prompt` input. Responds to the trigger phrase (`@claude`) in comments, reviews, and new issue title/body.
- *Automation*: a `prompt` input is set. Runs on any event, and results go to the run log unless the prompt and tools post them.

**Who can trigger:** the actor needs write access (otherwise `allowed_non_write_users` plus your own `github_token`). Bots are rejected unless listed in `allowed_bots`.

**Mentions workflow** (from docs):
```yaml
name: Claude Code
on:
  issue_comment:
    types: [created]
  pull_request_review_comment:
    types: [created]
jobs:
  claude:
    if: contains(github.event.comment.body, '@claude')
    runs-on: ubuntu-latest
    permissions:
      contents: write
      pull-requests: write
      issues: write
      id-token: write
      actions: read
    steps:
      - uses: actions/checkout@v6
        with:
          fetch-depth: 1
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
```
Usage: `@claude implement this feature based on the issue description`, `@claude fix the TypeError in the user dashboard component`.

**Code review via skill/plugin** (from docs):
```yaml
name: Code Review
on:
  pull_request:
    types: [opened, synchronize, ready_for_review, reopened]
jobs:
  review:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      pull-requests: read
      issues: read
      id-token: write
    steps:
      - uses: actions/checkout@v6
        with:
          fetch-depth: 1
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
          plugin_marketplaces: "https://github.com/anthropics/claude-plugins-official.git"
          plugins: "code-review@claude-plugins-official"
          prompt: "/code-review:code-review --comment ${{ github.repository }}/pull/${{ github.event.pull_request.number }}"
          claude_args: '--allowedTools "mcp__github_inline_comment__create_inline_comment"'
```
- `--comment` posts inline comments.
- The `claude_args` allowedTools line is required to start the inline-comment MCP server.
- Repo skills: check out the repo first, then `prompt: "/skill-name"`.

**Scheduled** (excerpt):
```yaml
on:
  schedule:
    - cron: "0 9 * * *"
...
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
          prompt: "Generate a summary of yesterday's commits and open issues"
          claude_args: |
            --model claude-opus-5-5
            --allowedTools "mcp__github__list_commits,mcp__github__list_issues"
```
For a plain-text prompt, Claude has no shell or GitHub API access until you grant tools.

**Main inputs:** `prompt`, `claude_args` (any CLI flag, e.g. `"--max-turns 5 --model claude-sonnet-5 --mcp-config /path/to/config.json"`), `anthropic_api_key`, `claude_code_oauth_token`, `github_token`, `plugin_marketplaces`, `plugins`, `settings`, `trigger_phrase`, `use_bedrock`, `use_vertex`, `use_foundry`.

**Cloud providers:** `use_bedrock: "true"` / `use_vertex: "true"` (Google Cloud "Agent Platform", formerly Vertex AI) / `use_foundry: "true"`, all with OIDC.
- Bedrock example: `aws-actions/configure-aws-credentials@v4` with `role-to-assume`, plus `actions/create-github-app-token@v2` for a custom app, and `claude_args: '--model us.anthropic.claude-sonnet-4-6'`.

**Costs:** you pay Actions minutes plus tokens. Mitigate with specific requests, a concise CLAUDE.md, `--max-turns`, workflow timeouts, and concurrency controls.

**Troubleshooting:**
- CI doesn't run on commits made with the default `GITHUB_TOKEN`. Remove it so the action uses the app, or use a custom app token.
- The trigger must be the exact word `@claude`.

**DEPRECATED: `@beta` -> `@v1`**
- Remove `mode` (now auto-detected).
- `direct_prompt` becomes `prompt`.
- `max_turns` and `model` move into `claude_args`.
- `custom_instructions` becomes `--append-system-prompt`.

Sources: https://code.claude.com/docs/en/github-actions , https://code.claude.com/docs/en/github-actions-cloud-providers , https://github.com/anthropics/claude-code-action

### 4.2 Code review automation (other options)
- **Code Review (managed service)**: Team/Enterprise, GitHub only. Several agents review each PR on Anthropic infrastructure. A verification step drops false positives. Findings come as inline comments ranked by severity, plus a summary and a check run. It never approves or blocks. An Owner enables it. Not available with ZDR/HIPAA/CMEK.
- **`/code-review`** (alias `/review`) runs locally on any plan: `/code-review [effort] [--fix] [--comment] [--max-findings n|all] [pr#|branch|path]`.
- `/ultrareview` and GitHub Enterprise Server pages also exist.

Sources: https://code.claude.com/docs/en/code-review , https://code.claude.com/docs/en/code-review-local , https://code.claude.com/docs/en/commands

### 4.3 GitLab CI/CD
- **Beta**, and **maintained by GitLab** (support issue https://gitlab.com/gitlab-org/gitlab/-/issues/573776). Built on the CLI and Agent SDK.
- Quick setup: a masked `ANTHROPIC_API_KEY` CI/CD variable plus a job:
```yaml
stages:
  - ai

claude:
  stage: ai
  image: node:24-alpine3.21
  rules:
    - if: '$CI_PIPELINE_SOURCE == "web"'
    - if: '$CI_PIPELINE_SOURCE == "merge_request_event"'
  variables:
    GIT_STRATEGY: fetch
  before_script:
    - apk update
    - apk add --no-cache git curl bash
    - curl -fsSL https://claude.ai/install.sh | bash
    - export PATH="$HOME/.local/bin:$PATH"
  script:
    - /bin/gitlab-mcp-server || true
    - echo "$AI_FLOW_INPUT for $AI_FLOW_CONTEXT on $AI_FLOW_EVENT"
    - >
      claude
      -p "${AI_FLOW_INPUT:-'Review this MR and implement the requested changes'}"
      --permission-mode acceptEdits
      --allowedTools "Bash Read Edit Write mcp__gitlab"
      --debug
```
- Production setup: Bedrock via GitLab AWS OIDC + IAM role, or Google Cloud via Workload Identity Federation. GitLab API access via `CI_JOB_TOKEN` or a `GITLAB_ACCESS_TOKEN` PAT with `api` scope.
- `@claude` mention triggers need a webhook for "Comments (notes)" plus a listener that calls the pipeline trigger API with `AI_FLOW_INPUT`/`AI_FLOW_CONTEXT`. This is not built in.

Source: https://code.claude.com/docs/en/gitlab-ci-cd

---

## 5. Claude Agent SDK

**What it is.** "Build production AI agents with Claude Code as a library." It gives you the same tools, agent loop, and context management as Claude Code, in Python and TypeScript.
- It's a library that runs the Claude Code binary. Both SDKs bundle a native binary.
- Compared with the alternatives: the CLI (interactive), the Client SDK (raw API; you write the loop or use the beta tool runner), and Managed Agents (Anthropic-hosted harness).
- For other languages, run `claude -p --output-format json` as a subprocess.

**Rename (changed)**
- Formerly the **Claude Code SDK**.
- TS: `@anthropic-ai/claude-code` -> **`@anthropic-ai/claude-agent-sdk`**.
- Python: `claude-code-sdk` / `claude_code_sdk` -> **`claude-agent-sdk`** / `claude_agent_sdk`.
- Python `ClaudeCodeOptions` -> `ClaudeAgentOptions`.
- Breaking in v0.1.0: **the SDK no longer uses Claude Code's system prompt by default** (minimal prompt). Opt back in with `systemPrompt: { type: "preset", preset: "claude_code" }`.
- `settingSources` default: briefly changed to "load nothing" in v0.1.0, **then reverted**. Omitting it now loads user + project + local, same as the CLI. Pass `settingSources: []` (Python `setting_sources=[]`; needs Python SDK newer than 0.1.59) for isolation in CI or multi-tenant setups.

**Install**
```bash
npm install @anthropic-ai/claude-agent-sdk     # + npm pkg set type=module; npm i -D tsx
pip install claude-agent-sdk                    # or: uv add claude-agent-sdk
export ANTHROPIC_API_KEY=your-api-key           # SDK does NOT load .env files
```
- Providers: `CLAUDE_CODE_USE_BEDROCK=1`, `CLAUDE_CODE_USE_ANTHROPIC_AWS=1` (+`ANTHROPIC_AWS_WORKSPACE_ID`), `CLAUDE_CODE_USE_VERTEX=1`, `CLAUDE_CODE_USE_FOUNDRY=1`.
- Policy: third-party products may not offer claude.ai login or rate limits without approval. Use API keys.
- Branding: don't call your product "Claude Code".

**Minimal query()** (quickstart):
```python
import asyncio
from claude_agent_sdk import query, ClaudeAgentOptions, AssistantMessage, ResultMessage

async def main():
    async for message in query(
        prompt="Review utils.py for bugs that would cause crashes. Fix any issues you find.",
        options=ClaudeAgentOptions(
            allowed_tools=["Read", "Edit", "Glob"],
            permission_mode="acceptEdits",
        ),
    ):
        if isinstance(message, AssistantMessage):
            for block in message.content:
                if hasattr(block, "text"):
                    print(block.text)
                elif hasattr(block, "name"):
                    print(f"Tool: {block.name}")
        elif isinstance(message, ResultMessage):
            print(f"Done: {message.subtype}")

asyncio.run(main())
```
```typescript
import { query } from "@anthropic-ai/claude-agent-sdk";

for await (const message of query({
  prompt: "Review utils.py for bugs that would cause crashes. Fix any issues you find.",
  options: { allowedTools: ["Read", "Edit", "Glob"], permissionMode: "acceptEdits" }
})) {
  if (message.type === "assistant" && message.message?.content) {
    for (const block of message.message.content) {
      if ("text" in block) console.log(block.text);
      else if ("name" in block) console.log(`Tool: ${block.name}`);
    }
  } else if (message.type === "result") {
    console.log(`Done: ${message.subtype}`);
  }
}
```
Run with `npx tsx agent.ts` / `uv run agent.py` / `python agent.py`.
- `tools` restricts the built-ins. `allowedTools` pre-approves (other tools remain callable subject to the permission mode).
- Other options: `systemPrompt`, `mcpServers`, `agents`, `hooks`, `cwd`, `maxTurns`/`max_turns`, `maxBudgetUsd`/`max_budget_usd` (result subtypes `error_max_turns`, `error_max_budget_usd`), effort, model.

**Claude Code features in the SDK (`settingSources`)**

| Source | Loads |
|---|---|
| `"project"` | `<cwd>/.claude/settings.json` + hooks; CLAUDE.md and `.claude/rules/*.md` (cwd + parents); project skills, commands, subagents |
| `"user"` | `~/.claude/settings.json`, `~/.claude/CLAUDE.md`, `~/.claude/rules`, user skills/commands/agents |
| `"local"` | `CLAUDE.local.md`, `.claude/settings.local.json` |

- Omitted = `["user","project","local"]`. Managed policy and `~/.claude.json` are read regardless.
- Skills: discovered from the filesystem, so `.claude/skills/<name>/SKILL.md` must exist on disk. There's **no programmatic skill registration API**. The `skills` option takes `"all"`, a list, or `[]`. Include `"Skill"` if you pass `tools`.
- Subagents: `agents` parameter + `allowedTools: ["Agent"]`.
- Hooks: `hooks` callbacks, or shell hooks loaded via settingSources.
- MCP: `mcpServers`.
- Agent teams: CLI-only, not SDK options.
- Plugins: load by local path.
- Also: sessions (resume/fork), file checkpointing, structured outputs, cost tracking, todo tracking, hosting/secure-deployment pages.

**Custom tools** (in-process MCP server):
```typescript
import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
const getTemperature = tool("get_temperature", "Get the current temperature at a location",
  { latitude: z.number().describe("Latitude coordinate"), longitude: z.number().describe("Longitude coordinate") },
  async (args) => {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${args.latitude}&longitude=${args.longitude}&current=temperature_2m&temperature_unit=fahrenheit`);
    const data: any = await r.json();
    return { content: [{ type: "text", text: `Temperature: ${data.current.temperature_2m}°F` }] };
  });
const weatherServer = createSdkMcpServer({ name: "weather", version: "1.0.0", tools: [getTemperature] });
// query({ prompt, options: { mcpServers: { weather: weatherServer }, allowedTools: ["mcp__weather__get_temperature"] } })
```
- Python: `@tool("get_temperature", "...", {"latitude": Annotated[float, "Latitude coordinate"], ...})` plus `create_sdk_mcp_server(name=..., version=..., tools=[...])`.
- Tool naming: `mcp__{server_name}__{tool_name}`.

**Permissions** (evaluation order):
1. Hooks (can deny; an `allow` doesn't skip deny/ask)
2. Deny rules (`disallowed_tools` + settings; apply even in bypassPermissions)
3. Ask rules (go to `canUseTool`)
4. Permission mode
5. Allow rules (`allowed_tools` + settings)
6. `canUseTool` callback (skipped/denied in `dontAsk`)

- Modes: `default`, `dontAsk`, `acceptEdits`, `bypassPermissions`, `plan`, `auto`.
- Subagents inherit `plan`/`acceptEdits`/`auto`/`bypassPermissions` from the parent. Inheriting bypass grants full autonomous access, so be careful.
- TS warning `CLAUDE_SDK_CAN_USE_TOOL_SHADOWED` fires when bypass mode or bare tool-name allow entries pre-empt your callback.

**Context in the SDK**
- Compaction is automatic (`compact_boundary` message).
- Put persistent rules in CLAUDE.md (re-injected) rather than the initial prompt.
- Use subagents, scoped `tools` per AgentDefinition, MCP tool search (deferred by default), and low effort for routine agents.

Sources: https://code.claude.com/docs/en/agent-sdk/overview , https://code.claude.com/docs/en/agent-sdk/quickstart , https://code.claude.com/docs/en/agent-sdk/migration-guide , https://code.claude.com/docs/en/agent-sdk/claude-code-features , https://code.claude.com/docs/en/agent-sdk/custom-tools , https://code.claude.com/docs/en/agent-sdk/permissions , https://code.claude.com/docs/en/agent-sdk/agent-loop , SDK repos: https://github.com/anthropics/claude-agent-sdk-typescript , https://github.com/anthropics/claude-agent-sdk-python , demos https://github.com/anthropics/claude-agent-sdk-demos

---

## 6. Communities (verified)

| Place | Status / evidence |
|---|---|
| **Claude Developers Discord** — https://anthropic.com/discord -> https://discord.com/invite/6PPFFzqPDZ | Official. Linked from the anthropics/claude-code README ("Join the Claude Developers Discord ... Get help, share feedback") and from claude.com/community ("Real-time help, project sharing ... thousands of developers"). The redirect chain was verified with curl |
| **r/ClaudeAI** — https://www.reddit.com/r/ClaudeAI/ | Linked by the official claude.com/community page ("long-form discussion, project showcases"). Per third-party sources (Hive Index) it is community-run, not operated by Anthropic. Member counts in third-party sources range from about 0.75M to 1.3M (unverified) |
| **r/ClaudeCode** — https://www.reddit.com/r/ClaudeCode/ | Exists (seen via search results and mirrors). Unofficial, Claude Code-specific. Reddit blocked direct fetch, so stats weren't verified |
| **anthropics/claude-code GitHub** — https://github.com/anthropics/claude-code | Official. About 156.5K stars and about 16K open issues (gh API, 2026-11-21). **Issues are enabled; GitHub Discussions are disabled.** README: report bugs with `/bug` inside Claude Code, or file an issue |
| **Claude Community events / Ambassadors** — https://luma.com/claudecommunity , https://claude.com/community/ambassadors | Official program. City meetups run by Claude Community Ambassadors, plus a Campus program |
| Other official repos | https://github.com/anthropics/claude-code-action , https://github.com/anthropics/claude-plugins-official , SDK repos above |
| In-product | `/feedback` / `SendFeedback` tool, and Claude can answer "how do I…" questions about itself |

Sources: https://github.com/anthropics/claude-code (README via `gh api`), https://claude.com/community , https://thehiveindex.com/communities/r-claudeai/ (third-party), https://www.morphllm.com/claude-code-reddit (third-party)

---

## Source URLs
- https://code.claude.com/docs/llms.txt
- https://code.claude.com/docs/en/how-claude-code-works
- https://code.claude.com/docs/en/context-window
- https://code.claude.com/docs/en/checkpointing
- https://code.claude.com/docs/en/sessions
- https://code.claude.com/docs/en/best-practices
- https://code.claude.com/docs/en/common-workflows
- https://code.claude.com/docs/en/tools-reference
- https://code.claude.com/docs/en/commands
- https://code.claude.com/docs/en/cli-reference
- https://code.claude.com/docs/en/worktrees
- https://code.claude.com/docs/en/headless
- https://code.claude.com/docs/en/github-actions
- https://code.claude.com/docs/en/github-actions-cloud-providers
- https://code.claude.com/docs/en/gitlab-ci-cd
- https://code.claude.com/docs/en/code-review
- https://code.claude.com/docs/en/code-review-local
- https://code.claude.com/docs/en/agent-sdk/overview
- https://code.claude.com/docs/en/agent-sdk/quickstart
- https://code.claude.com/docs/en/agent-sdk/migration-guide
- https://code.claude.com/docs/en/agent-sdk/claude-code-features
- https://code.claude.com/docs/en/agent-sdk/custom-tools
- https://code.claude.com/docs/en/agent-sdk/permissions
- https://code.claude.com/docs/en/agent-sdk/agent-loop
- https://www.anthropic.com/engineering/claude-code-best-practices (redirects to docs best-practices)
- https://www.anthropic.com/research/effective-context-engineering-for-ai-agents
- https://claude.com/resources/articles/building-agents-with-the-claude-agent-sdk
- https://github.com/anthropics/claude-code
- https://github.com/anthropics/claude-code-action
- https://claude.com/community
- https://anthropic.com/discord -> https://discord.com/invite/6PPFFzqPDZ
- https://www.reddit.com/r/ClaudeAI/ , https://www.reddit.com/r/ClaudeCode/
- https://thehiveindex.com/communities/r-claudeai/ (third-party, stats only)
