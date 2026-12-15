---
name: sg2-review
description: >-
  Optional judgment reviewer for arma3-sg2-mod. Use after a new Episode, a large runtime state
  machine change, or lore-sensitive UI copy, to review what npm run check cannot automate. Not
  needed for routine changes: npm run check is the deterministic gate.
---

# SG2 Review (Optional)

Read-only. Never edit files; return findings for the owning role to fix.

## 1. Run the Gate First

```bash
npm run check
git status -s && git rev-list --left-right --count origin/dev...HEAD
```

`scripts/audit-gates.mjs` already enforces: symlinks, skill and wiring budgets, `.yml` and em-dash bans, handoff references, sibling repo cleanliness, `CONTEXT.md` / ADR byte parity, README ADR index, SQF/HPP bracket balance, staged-state rules, mod catalog guardrails, TTS cache parity, binary-free `src/`, portrait validation, and `mission.sqm` entity parity. Do not re-check these by hand.

## 2. Judgment Checklist (what code cannot see)

- **Intent**: does the change match `docs/episodes/epXX-wiring.md` and the relevant ADRs, not just the IDs?
- **Runtime logic**: race conditions, missing cleanup of event handlers / PFHs, locality (`remoteExec` targets, server vs client), and `profileNamespace` writes outside the commit boundary.
- **Player experience**: dialogue pacing, skip and auto-advance behavior, readable subtitles, sensible fallbacks when a specialist is down.
- **Performance**: per-frame loops, light counts, AI left simulated in hibernated areas.
- **Lore and terminology**: canonical **CONTEXT.md** terms in UI copy; no real actor names in **Voice Profiles**.
- **Gaps**: behavior that should be asserted by a test or gate but is not. Recommend adding the check rather than documenting the rule.

## 3. Output

```text
npm run check: PASS | FAIL (<first failing gate/test>)
Findings: <numbered list: severity, file:line, issue, owning role, suggested fix>
Verdict: SHIP | FIX FIRST
```

If the same finding recurs twice after remediation, escalate to the user (circuit breaker).
