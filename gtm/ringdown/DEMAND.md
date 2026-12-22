# ringdown: what users said they want

One block per piece of evidence. The quote is verbatim from the URL; `gtm verify` fetches it.
Seeded from primary sources (FCC public notice, eCFR), then the X, forum, blog and paper lanes of `gtm prompt ringdown demand` run 2026-12-22.

### Regulators say providers still send vague, inaccurate or late 911 outage notices
https://docs.fcc.gov/public/attachments/DA-26-1033A1.pdf
> Public safety organizations have made us aware of many examples of providers sending vague, inaccurate, or unnecessary notifications.
who: FCC Public Safety and Homeland Security Bureau, public notice DA 26-1033
date: 2026-09-25
means: every PSAP notice is drafted from the outage record with all ten 4.9(h)(2) fields filled or marked MISSING, never improvised

### The rule itself sets the clock and the annual contact confirmation
https://www.ecfr.gov/current/title-47/section-4.9
> as soon as possible, but no later than within 30 minutes of discovering
who: 47 CFR 4.9(h)(4)
date: 2026-12-17
means: PSAP_NOTICE due at discovery plus 30 minutes; CONTACT_CONFIRM flags contacts older than 365 days under 4.9(h)(1)

### Texas 911 districts ask the FCC to pin accountability on the voice provider
https://x.com/th3_m0l3/status/2134952032410984562
> The Commission should confirm that the provider of the voice service remains responsible for 911
who: @th3_m0l3, reading the Texas 9-1-1 Alliance reply comments in the FCC 911 inquiry
date: 2026-12-21
means: the provider's NOC needs proof of who notified which PSAP and when, kept with the incident, not in someone's inbox

### State 911 authorities want vendor evidence in writing
https://x.com/SpartanXAI/status/2134710630888141208
> what evidence to require from vendors before that right exists
who: @SpartanXAI
date: 2026-12-20
means: a hash-chained receipt per notice is the evidence a 911 authority can ask a provider for

### A carrier outage with phones stuck on SOS and no public notice
https://x.com/fuzzypeanutz/status/2135151803054326058
> no public outage notice has been posted yet
who: @fuzzypeanutz
date: 2026-12-21
means: the clock comment and the ringdown-due label put the first notice on the incident the minute a duty comes due

### Citizens and 911 staff want to be told the system is down
https://news.ycombinator.com/item?id=49428662
> I think citizens have a right to know if the system is down or not.
who: vsgherzi on Hacker News, NYC 911 outage story
date: 2026-08-25
means: the PSAP notice duty is the first card on the incident, with its clause quoted

### A city 911 outage that officials kept quiet about
https://news.ycombinator.com/item?id=49428644
> NYC's 911 System Had an Outage. Officials Kept Quiet About It
who: ChrisArchitect, submitting the New York Times report to Hacker News
date: 2026-08-25
means: the first notice is a logged duty with a clock, so silence cannot be the default while the outage runs

### Telecom teams need notification and filing tracked as separate workflows on one incident
https://natewin.org/fcc-outage-notification-nors-workflows/
> Closing a technical incident should not automatically close associated notification or filing tasks.
who: Jordan Wells, NATEWIN
date: 2026-10-09
means: PSAP, FCC notification, initial and final report are separate duties on one outage record, each with its own status

### Outsourcing the notice does not outsource the duty
https://www.apcointl.org/psc/fcc-reminds-communications-providers-that-they-must-comply-with-9-1-1-outage-notification-obligations/
> they remain responsible for compliance with notification requirements even if they contract with third parties
who: APCO International
date: 2026-10-02
means: the logger is a named Jira user, checked against the project's team in Teamwork Graph, and recorded on the receipt

### Whether the 900,000 user-minute trigger is met is the filer's own number
https://btw.media/en/fcc-part-4-user-minutes-the-clock-the-carrier-starts
> How many end users are potentially affected is the filer's figure.
who: Daniel Kade, BTW Media
date: 2026-11-19
means: the live user-minute meter sums subscribers of the affected service areas and shows the crossing time
