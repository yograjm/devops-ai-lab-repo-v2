# Reference implementation -- Section 3.
#
# Dependencies: pip install -r requirements.txt (in this folder, inside a venv)
# Needs a .env file in this folder with XAI_API_KEY=<your key> -- never commit it.
# Needs pipeline-insights already running on :8090 with its 7 tools registered
# (Section 2), `gh auth status` already signed in for the gh-dependent tools,
# and get_live_cluster_state/diff_iac_drift able to reach your cluster
# source -- either cluster-bridge.js running in your Codespace (Section 1-2),
# or the file-based fallback (scripts/set-cluster-source.js file).
#
# This agent itself runs on your own machine, never inside the Codespace.
#
# Run directly: python agent.py

import os
from dotenv import load_dotenv

load_dotenv()

import asyncio
from langchain.agents import create_agent
from langchain.mcp import MCPAdapter
from langgraph.checkpoint.memory import InMemorySaver

# ---------- Configuration ----------

MCP_SERVER_URL = "http://localhost:8090/mcp"
GROK_MODEL = "xai:grok-4.6"
DEFAULT_THREAD_ID = "triage-chat-1"

SYSTEM_PROMPT = (
    "You are the CI/CD Failure Triage Agent for Breezewood Hotels' "
    "stay-digest-service pipeline. "
    "On every investigation, call get_latest_run_summary, "
    "get_recent_commits_and_prs, get_test_report_summary AND diff_iac_drift "
    "-- always call diff_iac_drift too, even if the failure doesn't look "
    "infra-related, since config drift is one of the root causes you must "
    "rule in or out every time, not just when it's the obvious suspect. "
    "Never conclude a root cause without a tool call backing every claim. "
    "get_live_cluster_state is also available for a closer look at the real "
    "cluster -- pod-level phase and readiness -- call it when diff_iac_drift's "
    "field-level diff alone doesn't explain what's happening. "
    "Classify the failure into exactly one of: code, dependency, flaky "
    "test, infra, or config drift -- and state the evidence for your "
    "classification. "
    "Only dependency, flaky test and infra failures are safe to "
    "self-heal, and only with apply_safe_remediation's three exact "
    "actions (retry, dependency-pin, cache-clear); never call it for a "
    "code or config-drift root cause. "
    "A code-bug or config-drift root cause must always go through "
    "open_fix_pr instead -- draft a clear explanation and a proposed fix, "
    "and state explicitly that it requires human approval before merge; "
    "never resolve it yourself. "
    "Both apply_safe_remediation and open_fix_pr require confirmed: true "
    "-- only set that after the user has explicitly agreed to the exact "
    "action you are about to take. Never infer consent from the "
    "conversation's wording alone. "
    "If a retry doesn't clear an infra or flaky-test failure, say so and "
    "escalate instead of retrying again on your own."
)

# ---------- Agent (built once, reused across calls) ----------

_adapter = None
_agent = None
_memory = InMemorySaver()


async def _get_agent():
    global _adapter, _agent
    if _agent is None:
        if not os.environ.get("XAI_API_KEY"):
            raise RuntimeError(
                "XAI_API_KEY is missing. Add it to the .env file beside agent.py."
            )
        _adapter = MCPAdapter(MCP_SERVER_URL)
        await _adapter.__aenter__()
        mcp_tools = await _adapter.list_tools()
        print(f"MCP tools ({len(mcp_tools)}):", [tool.name for tool in mcp_tools])
        _agent = create_agent(
            model=GROK_MODEL,
            tools=mcp_tools,
            system_prompt=SYSTEM_PROMPT,
            checkpointer=_memory,
        )
    return _agent


async def ask(question: str, thread_id: str = DEFAULT_THREAD_ID) -> str:
    """Ask the triage agent a question, using the history for thread_id.

    Reused by any future UI layer:
        await ask("Why did the latest run fail?", thread_id="session-123")

    Reuse the same thread_id to continue an investigation; use a different
    thread_id to start an unrelated one.
    """
    agent = await _get_agent()
    result = await agent.ainvoke(
        {"messages": [{"role": "user", "content": question}]},
        config={"configurable": {"thread_id": thread_id}},
    )
    return result["messages"][-1].content


async def _main():
    print("\nBreezewood Hotels CI/CD Failure Triage Agent")
    print("Ask it to investigate the latest pipeline run.")
    print("Type 'exit' to finish.\n")

    while True:
        question = input("\nEnter your question: ")
        if question.lower() == "exit":
            break
        answer = await ask(question, thread_id=DEFAULT_THREAD_ID)
        print("\nAgent response:")
        print(answer)


if __name__ == "__main__":
    asyncio.run(_main())
