# Ringdown: Devpost submission

Paste-ready fields.

## Project name
Ringdown: FCC 911 outage clocks for Jira

## Tagline (one line)
Thirty minutes to tell 911. Ringdown starts the clock when you find the outage.

## Elevator pitch
Ringdown turns a telecom outage ticket into the FCC Part 4 duty clock: PSAP notices due 30 minutes after discovery, the FCC notification, a live user-minute meter, drafted notices, and a hash-chained receipt for every notice a person makes.

## Category
Apps for Specialized Industries (telecom, public safety)

## Bonus targets
Teamwork Graph (connector in, Teamwork Graph reads), Best Agents (Rovo agent and actions), MCP (rovo:mcp), Marketplace (single-product Jira app, free listing)

## Inspiration
About 400 calls to 911 failed on AT&T's network on August 22, 2023, and eight 911 centres were never told in time: AT&T notified 307 of 315 on schedule. The FCC consent decree (DA 24-842, adopted August 26, 2024) turned the eight it missed into a $950,000 civil penalty. The FCC gives a provider 30 minutes from discovery to tell each affected 911 centre, and the outage lives in the ticketing tool while the user-minute math and the PSAP contacts live in spreadsheets. We built the clock where the outage is found.

## What it does
A NOC lead declares an outage on a Jira incident: affected service areas, start time, discovery time, complete loss, and whether a 911 facility, a 988 facility or special offices are affected (yes, no or unknown). From discovery:

- A live meter counts user-minutes toward 900,000 and names the minute the threshold is crossed ("612,000 of 900,000 user-minutes, reportable at 10:01").
- Every duty gets a due time, a countdown that turns red when late, and the quoted clause from 47 CFR 4.9: PSAP notice at discovery plus 30 minutes for each served 911 or 988 centre, follow-up two hours after the first call, the FCC notification (240 minutes for interconnected VoIP, 120 for cable and wireline), initial report at 72 hours, final report at 30 days.
- Unknown facts produce amber provisional duties with the clock already running. Ringdown never turns an unknown into "not reportable".
- Each PSAP contact shows its age against the annual confirmation rule, with a Confirm contact button.
- Draft notice fills all ten 4.9(h)(2) material-information fields from the outage record and prints a field the record cannot fill as MISSING.
- The person phones and emails the 911 centre, then logs the notice: who, when, channel, reference, and a hash of the text. Late notices are logged with the minutes late.
- A five-minute trigger comments on the Jira incident and labels it `ringdown-due` when a duty is within ten minutes of its deadline or overdue.
- Every write is a SHA-256 hash-chained receipt. One click verifies the chain; evidence exports as CSV and JSON.

The Ringdown NOC page ranks live outages by soonest duty, holds the PSAP and service-area directory with CSV import and dry run, history, receipts, and a labelled demo NOC.

## How we built it
Forge UI Kit (issue panel and global page), Forge storage with create-if-absent claims, a five-minute scheduled trigger, a Rovo agent with four actions, rovo:mcp, and a Teamwork Graph connector. The duty engine is a pure module: the same record, directory and clock always give the same answer, and every obligation quotes clause text copied from the eCFR snapshot dated 2026-12-17 saved in the repo. A test fails if any quoted text stops matching that file. Boundaries are tested in pairs (29 against 30 minutes, 899,999 against 900,000 user-minutes, VoIP against cable, unknown against no), and each pair was proven by breaking the rule and watching the suite go red. The receipt chain was proven the same way: change one receipt, or re-hash it on its own, and verification names the break.

Teamwork Graph runs both ways. The Ringdown PSAP Directory connector (`graph:connector`, object type `atlassian:document`) writes 14 objects into the graph on a demo site: 8 PSAP directory entries and 6 service-area footprints, each carrying the designated contact and the PSAPs a service area serves. Rovo search returns them as Ringdown PSAP Directory documents, and Rovo chat answers "which PSAPs does the Calder Bend VoIP softswitch A service area serve, and who is the designated contact for each" from those objects. Three reads run as the viewer: `atlassianTeamsBySpace` finds the team linked to the incident's project, `atlassianTeamMembers` lists its members, and `jiraWorkItemComments` reads who has already commented on the incident. The linked team decides who may log a notice, and a person outside it is refused with the team named.

There is no external egress, so Ringdown is eligible for Runs on Atlassian.

## Challenges we ran into
The rule text is dense. Cable and wireline notify in 120 minutes and file initial and final reports, interconnected VoIP notifies in 240 minutes or 24 hours and files only a final report, and the 30-minute PSAP clock in 4.9(h) runs separately from all of them. We modelled each limb as met, pending, unknown or no, and quote the limb that sets the clock. Teamwork Graph answers a missing scope with rows silently omitted, so every read has an UNKNOWN path that keeps the app working and says what the graph did not return.

## Accomplishments that we're proud of
A clock that starts where the outage is found, every deadline quoted from the rule, unknown facts that keep the clock running, and receipts that make "show us when you told the PSAP" a one-click export.

## What we learned
Teamwork Graph curated queries answer team and membership questions with no query registration, a Document connector object carries a required url, and a Rovo action can be both an agent skill and an MCP tool from one function.

## What's next for Ringdown
More Part 4 rule sets sit on the same limb model (met, pending, unknown, no), one quoted clause at a time.

## Built with
Atlassian Forge, Forge UI Kit, Forge KVS, Jira Cloud REST API, Rovo agents and actions, rovo:mcp, Teamwork Graph (connector and GraphQL reads), Node.js 24, JavaScript

## App ID
0489ba53-3a06-450d-8650-bc5ba42a6743

## Install link
https://developer.atlassian.com/console/install/0489ba53-3a06-450d-8650-bc5ba42a6743?signature=AYABeCZJOVf6y20wkEtr2lrMeoEAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBbLb5dlVjDY8onxd441Yj1QAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDGZRigUoTBvDCUbptQIBEIA7oDvmEZyP15pYuNd1MiMB0X04C%2BaXN4wq%2BpkVlkiLTcX2OA5tUoQ2zjAzKq6r7JFqEDiyhWg%2FdeLleswAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGkfvuMFneQRM0sXymrFWHoAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM9LvZ8Hw4%2B6Gx0dyVAgEQgDuLQglQ6d%2F%2BCqDoJUVDFGlhwP9VNLj8XFxp%2BJGrgfWMyYIqFYXo6yZK1dPhjZiBT6nGvlujkN6JVW8GWgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAUHBlOtwXCmWtVi9OLwYBiMAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAykMVXWKRFqmLhGEP8CARCAO%2Bu7pFpplw1Fp%2BVKCrdlx%2FzS77QxiqMVtDEoLzu%2BAQIubqr3TsVXVqnBkiDipkC6W4NOzI0ENZiiSUmrAgAAAAAMAAAQAAAAAAAAAAAAAAAAAAPoUUs0l0kri4GKA%2Fv%2Bt8P%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLmni%2Bh%2Bbu0ldJpBfkU9MiaymuTPYyt93%2FJL85h5N1P%2BiXdxTjNwYb0QsREWRmtm%2BmiKyT2nvMQirg3UlTUvNUTJDs%3D&product=jira

## Source
https://github.com/kamalbuilds/ringdown

## Testing instructions for judges
1. Install Ringdown from the link above on a Jira Cloud site. Enable Rovo on the site. A site admin grants the Teamwork Graph read scopes when prompted (Atlassian Administration, Apps, Connected apps, Ringdown), and turns on the Ringdown MCP tools under the same app to try the external MCP step.
2. Open **Ringdown NOC** from the Apps menu, choose **Demo**, **Load demo NOC**. Everything loaded is labelled DEMO and removable with **Purge demo**.
3. In Atlassian Administration connect the **Ringdown PSAP Directory** Teamwork Graph connector, then press **Sync directory to Teamwork Graph** in the NOC Directory tab. In Rovo search ask "which PSAPs does Harlan Ridge VoIP softswitch A serve and who is the contact".
4. Create a Jira work item "INC-204 Harlan Ridge softswitch A down". Open its **Ringdown** panel and declare an outage: area *Harlan Ridge VoIP softswitch A*, started `-25m`, discovered `now`, complete loss on, 911 facility *Yes*, 988 facility *No*, special offices *No*. Confirm three PSAP clocks due in 30 minutes, the FCC notification at 240 minutes quoting 47 CFR 4.9(g)(1)(i), the final report in 30 days, and the stale Harlan Ridge Sheriff Dispatch contact flagged under 4.9(h)(1).
5. Click **Draft notice** for Harlan Ridge County 911 Center. Fields (vii) to (ix) show MISSING. Fill the effect and cause under **Facts and details**, save, draft again: every field is filled. Click **Log the notice I made**, choose phone and email, submit. The duty turns green, the two-hour follow-up appears, and a receipt is added.
6. Make it fail yourself: on a second work item declare an outage with discovered `-40m` and start `-30m`. The PSAP clocks are red on arrival. On a third, set 911 facility to *Unknown*: duties are amber with a reason, not absent. Team-only logging is on by default (Settings): log from an account outside the team linked to the project and the log is refused with the team named.
7. Open the Rovo chat, pick the **Ringdown** agent, ask "Is this outage reportable and what is due when?" then "Draft the PSAP notice for INC-204". Ask it to log the notice: it asks whether a person already made it.
8. From an MCP client connected to the Ringdown MCP server, call `list-due-obligations`.
9. On the incident, **Verify receipt chain** and **Export evidence**.

## Video
Demo film, 2 minutes 19 seconds, in the Devpost video field. Script in DEMO_SCRIPT.md.
