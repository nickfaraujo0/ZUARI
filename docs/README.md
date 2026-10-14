# ZUARI documentation

| Read this | When you want to know |
|---|---|
| [PRD](PRD.md) | What we're building, for whom, why, requirements with status, success metrics, risks |
| [Tech stack](TECH_STACK.md) | Every technology used, versions, why chosen, env vars, gaps |
| [Architecture](ARCHITECTURE.md) | How the pieces fit: request flows, offline sync, auth, storage, deployment topology, decisions |
| [API reference](API.md) | `/api/mobile/*` and other endpoints, errors, compatibility rules |
| [Data model](DATA_MODEL.md) | Models, relationships, invariants, storage keys, migrations |
| [Security](SECURITY.md) | Controls, known gaps, launch checklist, secret rotation, incident response |
| [Testing](TESTING.md) | Test layers, how to run them, what's covered and not |
| [Roadmap](ROADMAP.md) | What's next, in order, with effort |
| [Runbook](RUNBOOK.md) | Operating it: deploys, jobs, backups, incident playbooks |
| [Deploy guide](../DEPLOY.md) | Going live step by step |
| [Contributing](../CONTRIBUTING.md) | Setup, conventions, PR checklist, how to add things |
| [Changelog](../CHANGELOG.md) | What changed |
| [Feature overview](../ZUARI_App_Overview.md) | Every web and mobile feature in plain language |
| [Product definition](../ZUARI_Complete_Project_Definition.md) | Original vision, brand, UX principles |

Per-package notes: [`zuari/README.md`](../zuari/README.md) (modules, demo accounts, integrations, e2e), [`mobile/README.md`](../mobile/README.md), [`packages/shared/README.md`](../packages/shared/README.md).

Keep these in step with the code: a change to behaviour, an env var, an endpoint or a permission updates the matching page in the same pull request.
