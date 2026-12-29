# FireOps AI

FireOps AI is a browser demo of how a factory team reviews a fire alarm. It shows the evidence available to a reviewer and the decisions that still need a person.

**[Open the simulated alarm](https://francischi-ark.github.io/fireops-ai-goai-2026/#/monitoring)** · [Take the nine-step tour](https://francischi-ark.github.io/fireops-ai-goai-2026/itc/?judge=itc#/home) · [中文说明](./README.md)

The interface is in Chinese. The demo uses synthetic data and precomputed results. It has no connection to live alarms, equipment controls or company databases. Do not use it for emergency decisions.

## Follow one alarm

1. On the risk map, find the **10:24** alarm for **PACK** in **事件队列** (event queue).
2. Look for **证据摘要** (evidence summary). The sample shows **5/5** checks, including a nearby detector check and a video review.
3. Find **待人工核实** (awaiting human verification). The demo marks all five checks as complete. A person still needs to verify the alarm.

<img src="./docs/images/simulated-alarm-evidence.png" width="278" alt="The simulated alarm shows all five evidence checks complete and still requires human verification.">

If the 3D view is unavailable, use the floor plan and the event details. On a phone, scroll down to the evidence summary.

## Explore the two public demos

- **[ITC 2027 P15](https://francischi-ark.github.io/fireops-ai-goai-2026/itc/#/home)** opens the factory overview. In the [guided tour](https://francischi-ark.github.io/fireops-ai-goai-2026/itc/?judge=itc#/home), use **下一步** (Next) to compare evidence and schedules. Step 5 shows the handoff to a person.
- **[GOAI 2026](https://francischi-ark.github.io/fireops-ai-goai-2026/?legacy=1#/home)** opens the original competition demo. Select **评委模式** (guided mode) to follow the three scenarios below.

### What to look for in the original demo

- **Alarm review.** Follow a simulated alarm through verification, dispatch, field feedback and the incident review.
- **False alarm.** Follow the maintenance ticket until the facilities team checks the repair.
- **Inspection.** Compare a draft finding with the corrective work and the inspector's follow-up.

In the original demo, roles share the same case in one browser tab. Refreshing clears that session. Other devices do not share its task state.

## Run a local copy

Use Python 3. Open a terminal in a clean copy of this public repository. The command serves files from the current directory and may expose them to your local network. Use a trusted, isolated environment.

```sh
python3 -m http.server 4173
```

Open `http://127.0.0.1:4173/#/home` in a browser with JavaScript enabled. The expected landing page is the ITC overview. Open **动态风险地图** (dynamic risk map) and repeat the PACK example above. Stop the server with Ctrl+C.

The public build runs without an application backend. For the original demo, the repository documents `tests/manual-handoff.cjs` for role handoffs and `tests/judge-tour.cjs` for the guided mode and pause behavior.

## Data and human review

Use only the supplied synthetic examples. Keep real incident reports, site plans, personal details, credentials and recordings out of the demo and public issues.

The agent workflow helps gather evidence, flag missing information and draft tasks. Authorized people decide whether to confirm an incident, dispatch a team, operate equipment, accept work or close a case. The demo cannot activate equipment or place emergency calls. Scripted approvals and sample metrics provide no evidence of real response times or safety outcomes.

## Report a problem

[Open a GitHub issue](https://github.com/Francischi-ARK/fireops-ai-goai-2026/issues) with the demo version, browser, screen width, steps, expected result and what you saw. Use the built-in example and quote only the relevant interface label. For translation feedback, include the Chinese label and your proposed English wording.

## License

The public code and synthetic data in this repository use the [MIT License](./LICENSE). Third-party libraries retain their own licenses.
