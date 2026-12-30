# triage-agent/

Empty to start. In **Section 3** you build a Python/LangChain agent here --
the CI/CD Failure Triage Agent -- that connects to `pipeline-insights`'s MCP
server (Section 2, now 7 tools) via `langchain.mcp`'s `MCPAdapter`, same
pattern as every other agent in this lab series: `create_agent`, model
`"xai:grok-4.6"`, conversation memory via `InMemorySaver`/`thread_id`.

Runs entirely on your own machine, like `pipeline-insights/` -- never inside
the Codespace.

Create a `.env` file here with your own `XAI_API_KEY` -- never commit it.

See `solutions/README.md` if you're short on time.
