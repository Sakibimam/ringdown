# Ringdown

**Thirty minutes to tell 911. Ringdown starts the clock when you find the outage.**

Ringdown is a Forge app for Jira and Jira Service Management that turns an outage ticket into the FCC Part 4 duty clock. A NOC lead declares the outage on the incident, and from that moment every deadline runs from discovery: the 30-minute notice to each affected 911 or 988 centre, the FCC notification, the follow-up two hours after the first call, the initial and final reports. A live meter counts user-minutes toward the 900,000 threshold and names the minute it will be crossed. Every notice a person makes becomes a hash-chained receipt.

About 400 calls to 911 failed on AT&T's network on August 22, 2023, and eight 911 centres were never told in time (FCC consent decree DA 24-842, August 26, 2024). AT&T had notified 307 of 315 centres on schedule. The eight it missed are the enforcement action. Ringdown exists so the eight are never a surprise: the countdown for each centre is on the incident, in red the moment it is late, with the clause it comes from.

## Architecture

![Ringdown architecture](docs/architecture.png)

The declared outage, the 911 center directory and the saved regulation text feed one rules engine. It produces a clock per duty and a draft per center. A person makes the call. A Teamwork Graph membership check decides who may log it, and the log becomes a hash-chained receipt.

```mermaid
flowchart LR
  O["Outage declared on a Jira issue"] --> E["FCC Part 4 engine"]
  D[("911 center directory")] --> E
  Q["eCFR 47 CFR 4.9 snapshot"] --> E
  E --> K["Duty clocks and user-minute meter"] --> N["Notice draft, gaps marked MISSING"]
  N --> P{"Person calls and logs"} --> R[("SHA-256 receipt chain")]
  S["Five-minute trigger"] --> J["Jira comment and label"]
  K --> S
  D -->|"connector"| G["Teamwork Graph"]
  G -->|"team membership check"| P
  AI["Rovo agent and MCP clients"] -->|"assess, list due"| E
```

### Why Atlassian MCP matters during an outage

During an outage, a network operations team may already be working in an AI client outside Jira. Ringdown's MCP server gives that client two read-only tools: **list-due-obligations** returns every open legal duty with its deadline, and **assess-outage** explains one incident with the clauses quoted. In the live test, an MCP client signed in through Atlassian and received the due list from the same engine that draws the clocks in Jira. Calls use the caller's own Jira permissions. Logging a notice is kept out of MCP, so a person records it.

## What a NOC lead sees

- **Declare outage** on any Jira work item: affected service areas, start time, discovery time, complete loss, and three yes / no / unknown facts (911 facility, 988 facility, special offices). Times accept `now`, `-25m`, `09:12` or a full date, read in the viewer's time zone.
- **A live user-minute meter**: "612,000 of 900,000 user-minutes, reportable at 10:01", with a progress bar and the subscriber count behind it.
- **Duty cards, soonest first**: each shows the due time, a countdown that turns red when late, a lozenge for pending, provisional, overdue or logged, and the quoted clause text from 47 CFR 4.9.
- **Provisional duties for unknown facts.** When a fact is unknown, or the outage has not yet lasted 30 minutes, the duty appears amber with the reason and its clock already running from discovery. An unknown fact never produces "not reportable".
- **PSAP checklist**: designated contact, how fresh the contact is under the annual confirmation rule in 4.9(h)(1), notice status, and a Confirm contact button that leaves a receipt.
- **Draft notice**: all ten material-information fields of 4.9(h)(2) are filled from the outage record and the provider settings. A field the record cannot fill is printed as MISSING with its number. The person phones the centre, sends the written notice, and logs what they did.
- **Log the notice I made**: who, when, channel (phone and email, NORS), a call reference and a hash of the text sent. Late notices are logged and flagged with the minutes late.
- **Receipts and evidence export**: every write appends a SHA-256 hash-chained receipt. One click verifies the chain; another exports the duty table as CSV and the full record as JSON.

The **Ringdown NOC** global page ranks every live outage by its soonest duty with overdue in red, and holds the Directory (service areas, PSAPs, CSV import with validation and dry run, Confirm contact), History with evidence export, Receipts, provider Settings and the labelled Demo tab.

People make the calls and file in NORS. Ringdown keeps the proof.

## The rules, quoted

Rules come from the eCFR snapshot dated 2026-12-17 saved in `rules/`. Every duty carries the clause number and the verbatim clause text, and a test fails if any quoted text stops matching the snapshot.

| Service | Trigger | Duty and clock from discovery | Clause |
|---|---|---|---|
| Interconnected VoIP | 30 minutes and a 911 or 988 special facility potentially affected | FCC notification in 240 minutes | 47 CFR 4.9(g)(1)(i) |
| Interconnected VoIP | 30 minutes, 900,000 user-minutes and complete loss, or special offices | FCC notification in 24 hours | 47 CFR 4.9(g)(1)(ii) |
| Interconnected VoIP | any notification duty | Final report in 30 days | 47 CFR 4.9(g)(2) |
| Cable | 30 minutes and 900,000 user-minutes, special offices, or a 911 or 988 facility | Notification in 120 minutes, initial report in 72 hours, final in 30 days | 47 CFR 4.9(a) |
| Wireline | the same limbs | Notification in 120 minutes, initial report in 72 hours, final in 30 days | 47 CFR 4.9(f) |
| 911 special facility | potentially affected | Notice to each served PSAP within 30 minutes; first follow-up two hours after the initial contact | 47 CFR 4.9(h)(4), (h)(5) |
| 988 special facility | potentially affected | Same 30 minute and two hour pattern | 47 CFR 4.9(i)(4), (i)(5) |
| PSAP contacts | any contact older than 365 days | Annual confirmation | 47 CFR 4.9(h)(1), (i)(1) |

The engine is a pure module (`src/part4/engine.js`): the same record, directory and clock always give the same answer. Boundaries are tested in pairs: 29 against 30 minutes, 899,999 against 900,000 user-minutes, VoIP against cable timing, and unknown against no.

## Teamwork Graph, both directions

- **In.** A graph connector writes the PSAP directory and the service-area footprints into Teamwork Graph as documents, so Rovo and search answer "which PSAPs does Harlan Ridge VoIP softswitch A serve and who is the contact". Only directory data crosses; outages, notices and receipts stay in Forge storage.
- **Out.** The panel reads Teamwork Graph as the viewer. `atlassianTeamsBySpace` names the team linked to the incident's Jira project, `atlassianTeamMembers` lists who is on it, and `jiraWorkItemComments` shows who is already working the incident. Team membership decides who may log a notice, and each receipt records how the logger was checked.

## Rovo agent and MCP

The **Ringdown** agent answers "Is this outage reportable and what is due when?" and "Draft the PSAP notice for this incident" from four actions:

| Action | Verb | What it does |
|---|---|---|
| `assess-outage` | GET | Duties with due times, status and quoted clauses, plus the user-minute meter |
| `draft-psap-notice` | GET | The notice text with every 4.9(h)(2) field, MISSING fields marked |
| `log-notification` | CREATE | Records a notice a person already made; asks for confirmation first |
| `list-due-obligations` | GET | Open duties across the outages the user can see, overdue first |

`rovo:mcp` exposes `assess-outage` and `list-due-obligations` to NOC tooling and AI on-call agents. Every call runs with the caller's own Jira permissions.

## The clock in the incident

A five-minute trigger comments on the Jira incident and adds the `ringdown-due` label when a duty is due within ten minutes or overdue: "PSAP notice for Harlan Ridge County 911 Center due in 8 min (47 CFR 4.9(h))". Each duty is announced once per tier, and a failed post is retried on the next run.

## Try it in five minutes

1. Install Ringdown on a Jira site and enable Rovo. A site admin grants the Teamwork Graph scopes when prompted.
2. Open **Ringdown NOC**, then **Demo**, then **Load demo NOC**. This loads 6 service areas in two invented counties, 8 PSAPs with 555 numbers (one contact confirmed 14 months ago), and 2 closed outages with complete notification logs and receipts. Everything is labelled DEMO and removable with **Purge demo**.
3. Create a Jira work item such as "INC-204 Harlan Ridge softswitch A down". In its **Ringdown** panel declare an outage on *Harlan Ridge VoIP softswitch A*, start `-25m`, discovered `now`, complete loss on, 911 facility *Yes*.
4. Watch the meter, the three PSAP clocks and the FCC notification at discovery plus 240 minutes. Open **Draft notice** for Harlan Ridge County 911 Center and read the MISSING fields. Fill the effect and cause in Facts and details and draft again.
5. Make it fail yourself: declare a second outage with discovered `-40m` and start `-30m` (read as 30 minutes before discovery). The PSAP clocks are red on arrival. Log one notice and its card turns green with the minutes late recorded. Set the 911 fact to *Unknown* on a third outage and watch the duties turn amber instead of disappearing. **Verify receipt chain** confirms the chain; a changed, removed or reordered receipt breaks it at that receipt's number, which the test suite proves.

## Under the hood

| Module | Purpose |
|---|---|
| `jira:issuePanel` | Per-incident clock, meter, duties, draft and log |
| `jira:globalPage` | Ringdown NOC |
| `scheduledTrigger` (five minutes) | Due-soon and overdue comments and label |
| `rovo:agent`, `action` | Agent with four actions |
| `rovo:mcp` | `assess-outage`, `list-due-obligations` |
| `graph:connector` | PSAP directory and footprints into Teamwork Graph |

Forge storage keys: `area:`, `psap:`, `outage:`, `notif:`, `notified:`, `alert:`, `receipt:`, `config:main`. There is no external egress, so the app is eligible for Runs on Atlassian. Source layout: `src/part4` (engine, quoted clauses, notice draft, time), `src/core` (service, directory import, receipts, Teamwork Graph reads and connector, demo seed), `src/frontend` (UI Kit), `src/index.js` (Forge handlers), `rules/` (eCFR text of 4.9 and 4.5).

## Develop

```
nvm use 24.22.2
npm ci
npm test
```

The tests drive the real `src/index.js` through a fake Forge SDK boundary (`test/fake-forge.js`): Jira REST, KVS with create-if-absent, Teamwork Graph answers scripted per operation, and the connector's `setObjects`.
