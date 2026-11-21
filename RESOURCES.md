# Claude Code Resources

Docs moved to **code.claude.com/docs/en/** (old docs.anthropic.com/en/docs/claude-code/* URLs return 301 redirects). Every lesson cites these pages. The raw research notes, with details copied from the docs, are in `./research/`.

## Knowledge

### Primary: official docs (highest trust)
- [Docs index (llms.txt)](https://code.claude.com/docs/llms.txt)
  Machine-readable list of every page. Use for: finding the canonical page for any feature.
- [Features overview](https://code.claude.com/docs/en/features-overview)
  The official comparison: context cost per feature, "Hook vs Skill" and similar tabs, the order to build your setup in. Use for: lesson 1, and any "which tool should I use?" question.
- [Explore the .claude directory](https://code.claude.com/docs/en/claude-directory)
  Every file that can live in `.claude/` and `~/.claude/`, when it loads, and its frontmatter fields. Use for: the inventory and the "choose the right file" table.
- [Context window](https://code.claude.com/docs/en/context-window)
  What is in context at startup, what survives compaction, an example token breakdown. Use for: the context lesson.
- [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works) · [Best practices](https://code.claude.com/docs/en/best-practices)
  The agentic loop, built-in tools, and current best-practice guidance (the old blog post now redirects here). Use for: fundamentals, the "what you can stop doing" list.
- [Memory (CLAUDE.md, AGENTS.md, rules, auto memory)](https://code.claude.com/docs/en/memory)
  The CLAUDE.md hierarchy, load timing, @imports, `.claude/rules/` with `paths:`. Use for: the memory and rules lessons.
- [Skills](https://code.claude.com/docs/en/skills) · [Commands](https://code.claude.com/docs/en/commands)
  SKILL.md frontmatter, progressive disclosure, `context: fork`; custom commands were merged into skills. Use for: the skills lesson.
- [Subagents](https://code.claude.com/docs/en/sub-agents)
  Agent file format, built-in agents, foreground vs background, isolation. Use for: the subagents lesson.
- [Hooks reference](https://code.claude.com/docs/en/hooks) · [Hooks guide](https://code.claude.com/docs/en/hooks-guide)
  All events, handler types, exit codes, JSON output, examples. Use for: the hooks lesson.
- [Settings](https://code.claude.com/docs/en/settings) · [Permissions](https://code.claude.com/docs/en/permissions) · [Permission modes](https://code.claude.com/docs/en/permission-modes) · [Sandboxing](https://code.claude.com/docs/en/sandboxing) · [Security](https://code.claude.com/docs/en/security)
  Settings precedence, permission rule syntax, the six modes. Use for: the settings and security lesson.
- [MCP](https://code.claude.com/docs/en/mcp)
  Adding servers, scopes, tool search, output limits. Use for: the MCP lesson.
- [Output styles](https://code.claude.com/docs/en/output-styles)
  Built-in and custom styles. Use for: the short output-styles section.
- [Plugins overview](https://code.claude.com/docs/en/plugins/overview) · [Create a marketplace](https://code.claude.com/docs/en/plugins/create-marketplace) · [Org distribution](https://code.claude.com/docs/en/plugins/org)
  Plugin layout, marketplace.json, rolling plugins out to a team. Use for: the plugins lesson.
- [Checkpointing](https://code.claude.com/docs/en/checkpointing) · [Sessions](https://code.claude.com/docs/en/sessions)
  `/rewind`, resume, fork. Use for: the sessions lesson.
- [Worktrees](https://code.claude.com/docs/en/worktrees) · [Common workflows](https://code.claude.com/docs/en/common-workflows)
  `claude -w`, `.worktreeinclude`, parallel sessions. Use for: the worktrees lesson.
- [Headless / programmatic](https://code.claude.com/docs/en/headless) · [CLI reference](https://code.claude.com/docs/en/cli-reference)
  `claude -p`, output formats, `--bare`. Use for: the headless lesson.
- [GitHub Actions](https://code.claude.com/docs/en/github-actions) · [GitLab CI/CD](https://code.claude.com/docs/en/gitlab-ci-cd) · [Code review](https://code.claude.com/docs/en/code-review)
  `anthropics/claude-code-action@v1`, auth options. Use for: the CI lesson.
- [Agent SDK overview](https://code.claude.com/docs/en/agent-sdk/overview) · [Quickstart](https://code.claude.com/docs/en/agent-sdk/quickstart) · [Using Claude Code features](https://code.claude.com/docs/en/agent-sdk/claude-code-features)
  `@anthropic-ai/claude-agent-sdk` / `claude-agent-sdk`, `query()`, `settingSources`. Use for: the SDK lesson.
- [Agent Skills specification](https://agentskills.io/specification)
  The open, portable skill format. Use for: what carries over beyond Claude Code.

### Secondary: Anthropic engineering writing
- [Effective context engineering for AI agents](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents)
  Why context is a limited resource. Use for: the reasoning behind the context lesson.
- [Building agents with the Claude Agent SDK](https://claude.com/resources/articles/building-agents-with-the-claude-agent-sdk)
  The agent loop applied outside coding. Use for: the SDK lesson.
- [anthropics/claude-code on GitHub](https://github.com/anthropics/claude-code) · [claude-code-action](https://github.com/anthropics/claude-code-action)
  Changelog, issues, action source code. Use for: checking whether behaviour is current.

## Wisdom (Communities)
- [Claude Developers Discord (official)](https://anthropic.com/discord)
  Linked from the claude-code README. Use for: real-world setups, asking practitioners.
- [r/ClaudeAI](https://www.reddit.com/r/ClaudeAI/) · [r/ClaudeCode](https://www.reddit.com/r/ClaudeCode/)
  Large community-run subreddits (r/ClaudeAI is linked from claude.com/community). Use for: workflow ideas. Quality varies, so check claims against the docs.
- [Claude community meetups](https://luma.com/claudecommunity)
  In-person Ambassador events. Use for: talking with practitioners.

## Gaps
- No official long-form video course found yet. Search again if a video resource is wanted.
- Claude Code changes weekly (docs reference v2.1.33x). Re-check the changelog before re-sharing the course.
