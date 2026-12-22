# Ringdown: live shot list

Every URL below was walked on the live sites. Screens recorded on the owner's site use part A. Rovo, the Teamwork Graph connector, MCP and the team gate use part B (demo site). Evidence frames sit in `evidence/` and `evidence/outside-org/`.

## A. Owner's site: https://sakibsworkspace-35305630.atlassian.net

NOC (global page): https://sakibsworkspace-35305630.atlassian.net/jira/apps/0489ba53-3a06-450d-8650-bc5ba42a6743/4725f4bf-00aa-46c4-9702-dcdbe452bf17
Issues: https://sakibsworkspace-35305630.atlassian.net/browse/KAN-1 (Harlan Ridge VoIP softswitch A down, 911 calls failing, declared) and https://sakibsworkspace-35305630.atlassian.net/browse/KAN-2 (Calder Bend cable headend East fibre cut, ready to declare on camera)

1. Install. Open the share link in `JUDGE-INSTALL-LINK.txt`. Choose the site, click Get app, then Install. Frame: consent screen, then the installed app on the site. (evidence/outside-org/00, 01)
2. One-click demo. Open the NOC URL. Click the Demo tab, then "Load demo NOC". Six service areas, 8 PSAPs, two closed outages appear in Directory and History. The banner time zone becomes America/New_York, the site's own zone. (outside-org/02 to 04)
3. Declare. Open KAN-2. Click the "View app actions" icon at the top right of the issue, then Ringdown. Pick the Calder Bend cable service area, set Outage started and Discovered a few minutes back, click "Declare outage and start the clocks". Frame: the panel's clocks, 47 CFR 4.9 clause on every notice card. (outside-org/05 shows the same panel on KAN-1)
4. Draft. On a PSAP notice card click "Draft notice". Frame: the drafted text, "Record, do not send" strip. (outside-org/06)
5. Log. Click "Log the notice I made", leave Phone and written email, time "now", click "Log the notice I made" in the dialog. Frame: card turns to a receipt with account, time, channel, content hash. (outside-org/07)
6. Overdue exposure. Open KAN-1 (declared earlier, clocks run). Frame: red banner "OVERDUE by ... PSAP notice ... All times in America/New_York" and the line "$X base forfeiture exposure for N late 911 centre notices, FCC 23-81 para. 49, the FCC's proposed base-forfeiture scale". Each overdue card repeats $10,000 per late centre. (evidence/13, 14, outside-org/05)
7. Clock alerts. On KAN-1 scroll to Comments. Frame the Ringdown comment "overdue by 17 min (47 CFR 4.9(i))" and the `ringdown-due` label in the Details column. Read-back: evidence/outside-org/10-kan1-clock-alert-comment-readback.json
8. NOC live board. Open the NOC URL, Live tab. Frame: banner with exposure line, KAN-1 and KAN-2 rows with countdowns. (outside-org/08)
9. Receipt chain. Open the History tab, pick the logged outage, frame the verify-receipt-chain result. (evidence/04, dev site)

## B. Demo site: https://one-atlas-d4p4w.atlassian.net

NOC: https://one-atlas-d4p4w.atlassian.net/jira/apps/0489ba53-3a06-450d-8650-bc5ba42a6743/4725f4bf-00aa-46c4-9702-dcdbe452bf17
Issues: https://one-atlas-d4p4w.atlassian.net/browse/INC-1, https://one-atlas-d4p4w.atlassian.net/browse/INC-2, https://one-atlas-d4p4w.atlassian.net/browse/INC-3

10. Rovo agent. Open Rovo chat, pick the Ringdown agent, ask "what 911 notices are due?". Frame: due list with clauses and the exposure line. (evidence/08)
11. Teamwork Graph connector. Open https://one-atlas-d4p4w.atlassian.net/jira/rovo-search?filter=&groupBy=none&text=Calder%20Bend&product=forge-connector-haN1MyNKmyDovgd6pckz3infDuHTjNO3-ringdown-directory . Frame: "Ringdown PSAP Directory" results (14 indexed objects: 8 PSAP entries, 6 service-area footprints). (evidence/09, 11)
12. Rovo chat over the directory. In Rovo chat type exactly: "Search the Ringdown PSAP Directory: which 911 PSAPs does the Calder Bend VoIP softswitch A service area serve, and who is the designated contact for each?" Frame the answer: Calder Bend 911 Emergency Communications (Lena Brandt, 937-555-0161), Calder Bend Fire and Rescue Dispatch (Tomas Reyes, 937-555-0162), 988 centre excluded. (evidence/12)
13. External MCP client. Terminal in `/Users/kamal/ringdown-mcp-client`: `node client.mjs`. Open the printed authorize URL, click Accept on the consent screen (site One-atlas-d4p4w). Frame the terminal: TOOLS [assess-outage, list-due-obligations], then the list-due-obligations result with `exposure.baseForfeitureUsd` and the overdue PSAP notices. Raw output: evidence/mcp-list-due-obligations-raw.txt. Admin switch shown first: admin.atlassian.com, Connected apps, Ringdown, Tools, "Expose tools to MCP-compatible apps: Enabled". (evidence/15, 16)
14. Team gate. Teams page of the project's linked team "Ringdown NOC Duty Desk" (member: Alana Grant only): https://home.atlassian.com/o/21d4fcbe-28f8-4179-b0ac-09a5935c742a/people/team/84976ca7-0df8-4c56-bb4b-46f1a97be1e5?cloudId=45fe8a9e-05a6-4b8f-ab95-d96fcb556cb1 . Frame Team links: Network Incidents (INC). Then open https://one-atlas-d4p4w.atlassian.net/browse/INC-1 as a non-member, scroll to the notice card "PSAP notice: Harlan Ridge EMS Communications", click "Log the notice I made", then the dialog button. Frame the red box: "Not saved. Only members of Ringdown NOC Duty Desk (linked to this Jira project in Teamwork Graph) may log a notice. Ask a team member to log it." (evidence/17)

Order on camera: 2, 3, 4, 5, 6, 7, 8, 10, 12, 13, 14.
