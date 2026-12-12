# Lesson 15 complete (2026-12-12)

Learner asked to commit lesson 15 and moved on to lesson 16 (The Agent SDK) without raising issues. The Agent SDK is one of their stated gaps ("little context").

Lesson 16 maps every earlier feature onto the SDK: setting_sources (the default loads what the CLI loads), tools vs allowed_tools, the permission order and can_use_tool, custom tools as in-process MCP, hook callbacks, subagents, structured output and sessions. The task builds a small incident-triage agent. Auto mode blocked the SDK install, as with the MCP SDK in lesson 08. The learner ran the install themselves, and the task was then tested end to end (research/04). The tests added `strict_mcp_config=True` and a "schema-valid isn't true" note to the lesson. Part V (workflows) is now complete; next is lesson 17 (Plugins & marketplaces), where the learner already owns a marketplace.
