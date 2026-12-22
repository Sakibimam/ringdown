# FCC 23-81, paragraph 49: base forfeiture per late 911 centre

Source: Federal Communications Commission, FCC 23-81, Notice of Apparent Liability (adopted 12 October 2023).
https://docs.fcc.gov/public/attachments/FCC-23-81A1.pdf

Paragraph 49, verbatim:

> For apparent violations of section 4.9 of the Commission's rules, we apply a per-affected PSAP formula. ... We will apply a base forfeiture for each PSAP that a provider fails to notify in a timely manner on a sliding scale basis: $10,000 per PSAP for the first 500 PSAPs, $5,000 per PSAP for the next 500 PSAPs, and $1,000 per PSAPs for each additional PSAP.

How Ringdown uses it (`psapForfeiture` in `src/part4/engine.js`):

- A 911 centre counts as late when its 47 CFR 4.9(h) notice is still unlogged past the 30 minute clock, or was logged after it.
- The figure is the FCC's proposed base-forfeiture formula from a Notice of Apparent Liability. It is an exposure estimate, not an assessed penalty.
- 988 centres and the FCC notification itself are not counted: paragraph 49 prices PSAPs.
