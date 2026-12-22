# ringdown: why we are building it, and why a user picks it

## The one sentence

Ringdown starts the FCC Part 4 outage clocks inside the Jira incident the moment a person declares the outage, and keeps a hash-chained receipt for every PSAP and FCC notice a person makes.

## Who it is for

NOC leads and regulatory counsel at US cable, wireline and interconnected VoIP providers that run incidents in Jira or Jira Service Management. On the receiving end, 911 and 988 centres get a notice that carries every field 47 CFR 4.9(h)(2) asks for.

## What they do today, and what breaks

The outage lives in the ticket. The 30 minute PSAP notice, the 240 minute VoIP FCC notification, the 900,000 user-minute test and the annual PSAP contact confirmation live in spreadsheets, a wiki page and someone's memory. A dispatcher in r/911dispatchers describes learning of a provider outage 45 minutes in with no formal notice that an issue existed, and the FCC's September 2026 public notice says public safety organizations have seen many vague, inaccurate or unnecessary provider notifications. NORS gets filed afterwards from chat scrollback.

## Why ringdown and not the others

- It runs where the incident already is: a Jira issue panel, a NOC board, a five minute trigger that comments and labels the incident, Rovo agent actions and an MCP server. Nothing to adopt beside Jira.
- Standalone PSAP notifiers such as OutagePilot sit outside the ticket, so the clock, the notice and the incident record drift apart.
- Generic SLA timers in Jira count from ticket creation. Ringdown counts from discovery, the legal anchor, and quotes the clause on every card.

## What makes it ours

- A deterministic duty engine: PSAP notices at discovery plus 30 minutes, follow-ups at two hours, FCC notification at 120 or 240 minutes by provider type, initial report at 72 hours, final report at 30 days. Every card quotes its 47 CFR 4.9 clause from an eCFR snapshot.
- Nothing is sent by software. A person phones and emails; Ringdown drafts the ten required fields (MISSING where the record is silent), then records who logged the notice, the channel, the time and a hash of the text.
- Receipts chain by SHA-256 and verify in one click; the export carries the chain verdict.
- The PSAP directory is published to Teamwork Graph so Rovo answers who to call, and team membership from the graph decides who may log.

## The bar for "it works"

On a real Jira Cloud site: declare an outage on an incident and see the PSAP 30 minute clock, the FCC clock and the user-minute meter; log a notice and see its receipt and the two hour follow-up; verify the receipt chain; see the five minute trigger comment and ringdown-due label on an incident 9 minutes from a deadline; ask the Ringdown Rovo agent which notices are due and get the open duties with their clauses; see 14 directory objects accepted in the Teamwork Graph connector. All of this ran on the live site on 2026-12-22.
