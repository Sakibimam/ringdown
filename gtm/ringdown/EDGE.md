# ringdown: tools that put us ahead

swept: 2026-12-22

What shipped recently (SDKs, protocol features, precompiles, papers, APIs, models) that teams on the
default stack are not using. Each entry ends adopted, spiked, rejected with a reason, or candidate.

### Teamwork Graph curated queries atlassianTeamsBySpace and atlassianTeamMembers
https://developer.atlassian.com/platform/teamwork-graph/curated-queries/
released: 2026-09-25 (Beta; docs page last updated that day)
edge: team membership for the incident's Jira project decides who may log a PSAP notice, with no query registration and no external system
competitors: none found; OutagePilot (outagepilot.com) is a standalone early-access PSAP notifier with no Jira or Teamwork Graph integration, and the gh query below returned no Forge or Jira Part 4 repo
status: adopted src/core/twg.js

### rovo:mcp module exposing action keys as MCP tools
https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/
released: 2026-12-21 (Preview; docs page last updated that day)
edge: NOC tooling and AI on-call agents call assess-outage and list-due-obligations with the user's own Jira permissions
competitors: none found for telecom outage duties
status: adopted manifest.yml

### Teamwork Graph connector Document object with required url and upper case category
https://developer.atlassian.com/platform/teamwork-graph/connector-reference/object-types-connectors/document/
released: 2025-07-16 (docs page last updated that day)
edge: the PSAP directory and service-area footprints become searchable Rovo knowledge ("which PSAPs does softswitch A serve and who is the contact"), 14 objects accepted on the live site
competitors: none found
status: adopted src/core/graph.js

### @forge/teamwork-graph 5.5.0 setObjects with per-object results
https://registry.npmjs.org/@forge/teamwork-graph
released: 2026-12-16
edge: typed Document objects and an accepted/rejected answer per object, so the connector reports exactly how many directory records the graph took
competitors: none found; gh search for Part 4 or PSAP repos created since 2026-06-25 returned 0
status: adopted src/core/graph.js

### @forge/api 8.6.1 requestTeamworkGraph
https://registry.npmjs.org/@forge/api
released: 2026-12-16
edge: user-context graph reads with the site's X-Query-Context added by the runtime, so team and commenter lookups run as the viewer
competitors: none found
status: adopted src/index.js

### FCC DA 26-1033 911 and 988 outage notification reminder
https://docs.fcc.gov/public/attachments/DA-26-1033A1.pdf
released: 2026-09-25
edge: the Bureau names vague, inaccurate and unnecessary notices as an enforcement target, so every Ringdown draft fills the 4.9(h)(2) fields from the outage record and prints MISSING for the rest
competitors: OutagePilot markets PSAP notification automation; no Jira-native tool found
status: adopted src/part4/notice.js

### Accelerating Incident Response: a hybrid approach for data breach reporting (arXiv 2602.22244)
https://arxiv.org/abs/2602.22244
released: 2026-02-24
edge: fixes the report fields to the regulator's own form schema and leaves validation to a human, the same shape as Ringdown's PSAP notice draft that a person reads, phones and logs
competitors: none found applying it to telecom outage notices
status: adopted src/part4/notice.js

### Policy-Gated Verifiable Inference for GraphRAG (arXiv 2612.20492)
https://arxiv.org/abs/2612.20492
released: 2026-12-13
edge: receipts committed to an append-only Merkle log let a third party verify inclusion offline with a public key
competitors: none found in telecom compliance tooling
status: rejected a linear hash chain already verifies each outage's receipts in one pass and the export carries the chain verdict; Merkle inclusion proofs only pay off at thousands of receipts per outage

## Sweep log

- social "NORS outage FCC" -> 1 hits, none inside the 180 day window
- social "Part 4 outage reporting FCC" -> 11 hits, 8 inside the window, none about outage notification workflows
- hn.algolia "911 outage" -> 2 hits, NYC 911 outage story 2026-08-25 used in DEMAND.md
- arxiv "all:incident AND all:compliance AND all:notification" -> 5 hits, 2602.22244 adopted
- arxiv "all:append-only AND all:Merkle AND all:audit" -> 6 hits, 2612.20492 rejected
- npm "@forge/teamwork-graph time" -> 1 hits, 5.5.0 released 2026-12-16
- gh "FCC outage NORS created>2026-06-25" -> 0 hits, control query "atlassian forge" returned 8
- fanout "recent posts on FCC outage notification deadlines" -> 43 hits, natewin.org, apcointl.org, btw.media used in DEMAND.md
