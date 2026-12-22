# ringdown: what users said they want

One block per piece of evidence. The quote is verbatim from the URL; `gtm verify` fetches it.
Seeded from primary sources (FCC orders, eCFR). The X, forum, blog and paper minimums are filled by `gtm prompt ringdown demand`.

### Regulators enforce the 30 minute PSAP notice, so providers need the clock where the outage lives
https://docs.fcc.gov/public/attachments/DA-24-842A2.pdf
> failed to timely notify eight potentially affected PSAPs
who: FCC Enforcement Bureau, AT&T consent decree
date: 2024-08-26
means: the PSAP notice clock starts at discovery inside the incident and every notice leaves a receipt

### The rule itself sets the clock and the annual contact confirmation
https://www.ecfr.gov/current/title-47/section-4.9
> as soon as possible, but no later than within 30 minutes of discovering
who: 47 CFR 4.9(h)(4)
date: 2026-12-17
means: PSAP_NOTICE due at discovery plus 30 minutes; CONTACT_CONFIRM flags contacts older than 365 days under 4.9(h)(1)
