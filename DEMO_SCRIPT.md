# Ringdown: 150 second demo script

One take, human voice. Screen: Jira with the Ringdown NOC and the INC-1 panel. Times are on screen as clock times.

## Setup before recording
- Demo NOC loaded. Provider settings saved (the demo loads them).
- Jira work item INC-2 "Calder Bend cable trunk fibre cut" with an outage declared on *Calder Bend cable headend East*, discovered 17 minutes before the take, 911 facility Yes. The five-minute trigger comments on INC-2 when a PSAP duty is within ten minutes; let one tick pass before recording so the comment "PSAP notice for Calder Bend 911 Emergency Communications due in 8 min (47 CFR 4.9(h))" is on the incident.
- Jira work item INC-1 "Harlan Ridge softswitch A down" (the key on the live site one-atlas-d4p4w.atlassian.net). Film the declare beat on a fresh work item with no outage yet, for example INC-3 "Calder Bend softswitch A down", and use its area in place of Harlan Ridge.
- An MCP client connected to the Ringdown MCP server (external tools enabled under Connected apps).
- Rovo search and the Ringdown agent open in a second tab.

## Beats

**0:00 to 0:15. The cold open.**
On screen: the FCC consent decree text, "failure to transmit approximately 400 calls to 911 and to make timely notifications to eight Public Safety Answering Points".
Voice: "August 2023. About four hundred calls to 911 failed, and eight 911 centres were not told in time. The FCC gives you thirty minutes."

**0:15 to 0:35. Find it, declare it.**
On screen: a fresh work item (INC-3 on the live site), Ringdown panel, Declare outage. Area *Calder Bend VoIP softswitch A*, started `-25m`, discovered `now`, complete loss on. Submit.
Voice: "The NOC lead finds the outage on the incident and declares it. The clock starts at discovery, not in a spreadsheet afterwards."
On screen: the meter appears: user-minutes counting up toward 900,000, "reportable at" a clock time 49 minutes after the start.

**0:35 to 0:55. The duties.**
On screen: set 911 facility to Yes, save. Three PSAP cards due in 30 minutes. FCC notification due in 240 minutes quoting 47 CFR 4.9(g)(1)(i). Final report in 30 days. Scroll once to show the clause text under each card.
Voice: "Three centres to tell in thirty minutes. The FCC notification at two hundred forty, because this is VoIP. Every card quotes its clause."

**0:55 to 1:10. Teamwork Graph.**
On screen: Rovo search "which PSAPs does Harlan Ridge VoIP softswitch A serve and who is the contact", the answer from the connector. Back on the panel: Who may log shows the team and its members from Teamwork Graph; the PSAP checklist flags Harlan Ridge Sheriff Dispatch STALE, 14 months, 4.9(h)(1).
Voice: "The directory lives in Teamwork Graph, so Rovo answers who to call. The graph also says who on this project may log a notice, and one contact is fourteen months old, flagged under the annual confirmation rule."

**1:10 to 1:30. Draft, call, log.**
On screen: Draft notice for Harlan Ridge County 911 Center. Fields (vii) to (ix) show MISSING. Type the effect and cause, save, draft again: all ten filled. Then Log the notice I made, phone and email, submit. Card turns green, the two-hour follow-up appears, a receipt row appears.
Voice: "Ringdown drafts every required field and shows what is missing instead of guessing. The lead makes the call, then logs it. Green card, follow-up clock, receipt."

**1:30 to 1:50. The board.**
On screen: Ringdown NOC, Live tab: INC-1 and INC-2 ranked by soonest duty. Cut to the INC-2 incident showing the clock's comment "PSAP notice for Calder Bend 911 Emergency Communications due in 8 min (47 CFR 4.9(h))" and the ringdown-due label.
Voice: "Two live outages, ranked by what is due first. The clock comments on the incident when a deadline is eight minutes away, so the people working the ticket see it."

**1:50 to 2:05. MCP.**
On screen: MCP client calls `list-due-obligations`; the JSON lists open duties with clauses and minutes left.
Voice: "NOC tooling and AI on-call agents ask the same question through MCP, with the caller's own Jira permissions."

**2:05 to 2:20. Close it, prove it.**
On screen: Mark service restored, Export evidence (CSV and JSON), Verify receipt chain: "Receipt chain verified".
Voice: "When service is back, the evidence export is one click, and the receipt chain verifies."

**2:20 to 2:30. Close.**
On screen: Ringdown wordmark over the NOC board.
Voice: "Ringdown. Start the clock when you find the outage."
