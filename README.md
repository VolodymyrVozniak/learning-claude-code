# Claude Code, from fundamentals to mastery

A self-paced course on [Claude Code](https://code.claude.com/docs/en/) for engineers who already use it day to day and want to know *why* it behaves as it does: what every extension point does, when it loads into context, and how to build each one yourself.

- **17 short lessons**, 10–15 minutes each
- **Quizzes with instant feedback**, and every answer is explained
- **An optional hands-on terminal task** at the end of each lesson
- Examples rotate across TypeScript, DevOps (Kubernetes, Terraform, GCP), Python analytics and ML
- Every claim links to the official docs

## How to read it

It's plain HTML with no build step and no dependencies.

```bash
git clone https://github.com/VolodymyrVozniak/learning-claude-code
cd learning-claude-code
xdg-open index.html     # macOS: open index.html
```

Start at `index.html`. Keep the [feature map](reference/feature-map.html) and the [glossary](reference/glossary.html) open as you go. Pages follow your OS light or dark setting, have a toggle that remembers your choice, and always print in light colours.

Each lesson stands on its own. If you already know a topic, skip ahead. Do the quizzes before re-reading: having to recall an answer is what makes it stick.

## Outline

**Part I · The mental model**
1. [The map: every extension point, two questions](lessons/0001-the-map.html)
2. [The context window](lessons/0002-the-context-window.html)

**Part II · Guidance: telling Claude things**

3. [CLAUDE.md, AGENTS.md & auto memory](lessons/0003-claude-md-agents-md-auto-memory.html)
4. [Rules: `.claude/rules/`](lessons/0004-rules.html)
5. [Output styles](lessons/0005-output-styles.html)

**Part III · Capabilities: giving Claude abilities**

6. [Skills (and what happened to slash commands)](lessons/0006-skills.html)
7. [Subagents](lessons/0007-subagents.html)
8. [MCP servers](lessons/0008-mcp-servers.html)

**Part IV · Enforcement: guarantees, not requests**

9. [Settings, permissions & modes](lessons/0009-settings-permissions-modes.html)
10. [Hooks](lessons/0010-hooks.html)
11. [Choosing the right tool](lessons/0011-choosing-the-right-tool.html)

**Part V · Workflows**

12. [Sessions, checkpoints & /rewind](lessons/0012-sessions-checkpoints-rewind.html)
13. [Worktrees & parallel sessions](lessons/0013-worktrees-parallel-sessions.html)
14. [Headless mode](lessons/0014-headless-mode.html)
15. [Claude in CI: GitHub Actions & GitLab](lessons/0015-claude-in-ci.html)
16. [The Agent SDK](lessons/0016-agent-sdk.html)

**Part VI · Sharing**

17. [Plugins & marketplaces](lessons/0017-plugins-marketplaces.html)

## Prerequisites

- Claude Code installed, and some everyday experience with it. The course moves quickly over the basics.
- For the hands-on tasks: a terminal, `git` and `jq`. Lesson 08 also needs Python, lesson 16 needs `uv` (or pip), and lesson 15 optionally a scratch GitHub repo.
- Some tasks make real model calls. Each one costs a few cents.

## How current is it?

Claude Code changes fast. Lessons were checked against the official docs and the changelog while they were written, from **v2.1.337 to v2.1.346 (December 2026)**. Where a lesson says "tested", the commands were run on v2.1.345. If something behaves differently for you, trust the linked doc page: each lesson ends with its primary source.

## Repository layout

| Path | What's there |
|---|---|
| `index.html` | Course home and outline |
| `lessons/` | The 17 lessons |
| `reference/` | Feature map (cheat sheet) and glossary |
| `assets/` | Shared CSS, the theme toggle and the quiz script |
| `research/` | Notes taken from the docs while writing, with version numbers. Useful for checking a claim. |
| `RESOURCES.md` | Curated links to the official docs and community resources |
| `MISSION.md`, `NOTES.md`, `learning-records/` | The author's own course goals and progress notes. You don't need them to take the course. |

## Contributing

Found something outdated or wrong? Open an issue or a pull request, and link the doc page or changelog entry that shows the change. When you edit pages, use the CSS variables in `assets/course.css` rather than fixed colours, so both themes keep working.
