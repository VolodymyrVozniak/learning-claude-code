# Notes

- Course is intended to be shared (in git) with teammates from mixed teams: TS devs, DevOps (K8s/Terraform/GCP), Python analytics, ML. Keep examples generic or rotate across these domains.
- Lessons must be self-contained: define terms, explain every quiz answer. "Ask follow-ups" note should tell readers to ask *their own* Claude Code session.
- 10–15 min lessons, quizzes, plus an optional hands-on terminal task at the end (learner will often skip it; keep it short and concrete).
- Learner wants a dedicated context lesson and, in every feature lesson, a "when/how does this load into context" section.
- Learner wants concrete differences + examples between hooks, rules, skills, subagents, commands etc. Priority.
- English only. Default output style preferred (they don't use custom ones).
- Learner strongly prefers **dark mode**. Every page (lessons, references, index) must load `assets/theme.js` in `<head>` (no defer) before `course.css`. Use CSS variables only, no hard-coded colours, so both themes work. Print always uses light colours.
