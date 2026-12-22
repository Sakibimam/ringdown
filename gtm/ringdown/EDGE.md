# ringdown: tools that put us ahead

swept: 2026-12-22

What shipped recently (SDKs, protocol features, precompiles, papers, APIs, models) that teams on the
default stack are not using. Each entry ends adopted, spiked, rejected with a reason, or candidate.

### Teamwork Graph curated queries atlassianTeamsBySpace and atlassianTeamMembers
https://developer.atlassian.com/platform/teamwork-graph/curated-queries/
released: Preview, read 2026-12-22
edge: team membership for the incident's Jira project decides who may log a PSAP notice, with no query registration and no external system
competitors: none found; query "Forge FCC outage PSAP notification Jira" on Devpost search returned no Part 4 app (as of 2026-12-22, not exhaustive)
status: adopted src/core/twg.js

### rovo:mcp module exposing action keys as MCP tools
https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/
released: Preview, read 2026-12-22
edge: NOC tooling and AI on-call agents call assess-outage and list-due-obligations with the user's own Jira permissions
competitors: none found for telecom outage duties
status: adopted manifest.yml

### Teamwork Graph connector Document object with required url
https://developer.atlassian.com/platform/teamwork-graph/connector-reference/object-types-connectors/document/
released: read 2026-12-22
edge: the PSAP directory and service-area footprints become searchable Rovo knowledge ("which PSAPs does softswitch A serve and who is the contact")
competitors: none found
status: adopted src/core/graph.js

## Sweep log

- FCC DA 26-1033 "911 outage reminder" -> read, rules unchanged for the duties implemented
- Forge manifest schema 13.11.0 "app.rovo" -> property not yet accepted by the released validator; documented in manifest.yml
