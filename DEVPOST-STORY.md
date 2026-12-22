**Ringdown is a Jira app for phone companies. When their network fails and 911 calls may not get through, it starts the legal notification deadlines, drafts each notice, and records proof of who was told and when.**

**Who it is for:** network operations and compliance teams at US telecom providers.

**Why it matters:** on August 22, 2023, about 400 calls to 911 failed on AT&T's network. AT&T notified 307 of 315 emergency call centers on time and missed eight. The result was a $950,000 civil penalty (FCC consent decree DA 24-842).

**The gap:** the FCC gives a provider 30 minutes from discovering an outage to notify each affected 911 center. The outage is logged in a ticket, while the rules, the contacts and the math often sit in other documents. Ringdown puts them on the ticket.

## An outage, minute by minute

- **Minute 0: outage discovered.** The shift lead opens the Jira incident and enters the affected area, the start and discovery times, and whether 911 service is affected.
- **Seconds later: the clocks start.** Each affected 911 center gets its own 30-minute countdown. FCC filings get theirs, based on the type of service. Every deadline quotes the regulation behind it, 47 CFR 4.9.
- **While the outage runs: the size is measured.** A live meter counts user-minutes (users affected multiplied by minutes down) toward the 900,000 reporting threshold and shows when it will be crossed.
- **Before minute 30: the notice is drafted.** Ringdown fills in the required fields from the incident and marks anything absent as MISSING. A person makes the call and sends the email.
- **After the call: proof is saved.** The person logs who was told, when and how. Ringdown stores a receipt linked to the previous one by a SHA-256 hash.
- **As a deadline comes within ten minutes: a warning.** A check that runs every five minutes comments on the incident and labels it.
- **Later, when a regulator asks:** export the evidence as CSV or JSON and verify the receipt chain in one click.

If the lead does not yet know whether 911 is affected, the clock runs anyway and is marked provisional.

## How the deadlines are calculated

A rule engine in plain JavaScript does it, with no AI model involved. The same facts always give the same deadlines. The regulation text is a saved copy of the official eCFR dated December 17, 2026, and a test fails if any quote in the app stops matching it.

## Which Atlassian technologies do what

- **Forge and UI Kit:** the Ringdown panel on each Jira issue, and the Ringdown NOC page that ranks live outages by the next deadline.
- **Forge scheduled trigger and storage:** the five-minute deadline check, the contact directory and the receipts. The app makes no external network calls.
- **Teamwork Graph, writing:** a connector publishes the 911 center directory and service areas, so Rovo search can answer which centers an area serves and whom to contact.
- **Teamwork Graph, reading:** finds the team linked to the project and its members. Someone outside that team is refused when they try to log a notice.
- **Rovo agent:** answers "Is this outage reportable, and what is due when?" and drafts notices.
- **Atlassian MCP:** lets an outside AI client list the duties that are due.
- **Jira REST API:** reads the incident, then adds comments and labels.

## Architecture

![Ringdown architecture](https://raw.githubusercontent.com/Sakibimam/ringdown/master/docs/architecture.png)

The declared outage, the 911 center directory and the saved regulation text feed one rules engine. It produces a clock per duty and a draft per center. A person makes the call. A Teamwork Graph membership check decides who may log it, and the log becomes a hash-chained receipt.

## Why Atlassian MCP matters during an outage

During an outage, a network operations team may already be working in an AI client outside Jira. Ringdown's MCP server gives that client two read-only tools: **list-due-obligations** returns every open legal duty with its deadline, and **assess-outage** explains one incident with the clauses quoted. In the live test, an MCP client signed in through Atlassian and received the due list from the same engine that draws the clocks in Jira. Calls use the caller's own Jira permissions. Logging a notice is kept out of MCP, so a person records it.

## What has been tested

66 automated tests check both sides of the key limits, such as 29 and 30 minutes, or 899,999 and 900,000 user-minutes. On a live Jira site, a person outside the linked team was refused, and an MCP client received the list of due duties.

## Try it in three minutes

1. Install the app, open **Ringdown NOC** from the Apps menu, then choose **Demo** and **Load demo NOC**. The data is labelled DEMO.
2. Create a Jira issue, open its **Ringdown** panel and declare an outage for *Harlan Ridge VoIP softswitch A*, discovered *now*, with the 911 facility set to *Yes*.
3. Watch the three 911 center clocks start, then click **Draft notice**.
4. Log the notice, then click **Verify receipt chain**.

Source code: https://github.com/Sakibimam/ringdown
