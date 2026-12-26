# Assistant workflow and manual handoff

This branch adds a reusable operating playbook to the existing Gemini system prompt, and a deterministic zero-cost local planner. It is not model retraining or new tool access.

- Configure VAMPIEE_ACCESS_CODE privately before submitting these briefs. Use the existing chat UI or authenticated chat API.
- Type `plan: fix the repository build`, `plan: match a rental lead`, or `plan: draft a quotation`.
- Brain Center: copy its existing VAMPIEE manual task handoff and paste it as the chat message. The planner recognizes that exact format.
- Notes: manually review a brief, remove owner contacts and sensitive information, and paste as `note brief: ...`. No notebook API, shared login, auto-sync or content transfer is enabled.
- Plans are returned before model calls and chat recording. They are not execution, task persistence, verified dispatch, or completion.
- Normal model chat receives the operating playbook; existing memory remains unchanged. The model is not guaranteed to follow every instruction.
- Run `node --test scripts/test-assistant-workflow.mjs` on Node 24+. Full application build and real authenticated browser/device test remain separate gates.
