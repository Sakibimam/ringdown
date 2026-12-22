# ringdown: design

What the user sees and does, screen by screen, and the visual system it uses.

## The core loop

A person opens a Jira work item, opens the Ringdown panel, and declares the outage: affected service areas, when it started, when it was discovered. Discovery is the legal anchor and cannot be edited afterwards. The panel answers at once with the duties soonest first, the user-minute meter and the clause behind each card. The person makes the call, then logs the notice. The card turns green, the follow-up clock appears and a receipt row is added. When service returns they mark it restored, export the evidence and verify the receipt chain.

## Screens

- Issue panel (UI Kit, native): status banner with the soonest duty and its time left, user-minute meter with crossing time, duty cards, Draft notice and Log the notice I made on every PSAP card, outage facts form, Who may log, receipts table with Verify receipt chain and Export evidence.
- Ringdown NOC global page: Live board ranked by soonest duty with an overdue count in the tab, Directory (PSAPs, service areas, CSV import with dry run, Teamwork Graph sync), History, Receipts, Settings (provider and timezone) and Demo (load and purge labelled demo data).
- Incident itself: the five minute trigger posts a comment and the ringdown-due label when a duty is within ten minutes or overdue.
- Rovo: the Ringdown agent and the MCP tools assess-outage and list-due-obligations answer from the same duty engine.

## States (empty, loading, error, success)

- Empty: no outage declared says so and that a person declares it; Ringdown never infers an outage.
- Loading: panels render from one resolver call; the NOC shows counts after the first read.
- Error: a refused Teamwork Graph read is shown as UNKNOWN with the reason, never as not a member; a bad directory import saves nothing and lists the rows.
- Success: a logged notice shows Logged with its receipt number and hash prefix; verification shows the receipt count and chain head.

## Visual system

Atlassian UI Kit components only, so the panel looks native in Jira. Colour carries state: amber for provisional or pending, red for overdue and for the declare action, green for logged. Times are shown in the provider's timezone with the clock time first. The app icon is a dial with a 30 minute wedge and two ring arcs on a dark tile.
