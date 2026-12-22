// Quoted rule text for every obligation Ringdown computes. Each text is a
// verbatim fragment of the eCFR snapshot in rules/ecfr-4.9-2026-12-17.md; the
// test suite fails if a fragment stops matching that file.
const CABLE_HEAD = 'All cable communications providers shall submit electronically a Notification to the Commission within 120 minutes of discovering that they have experienced on any facilities that they own, operate, lease, or otherwise utilize, an outage of at least 30 minutes duration that:';
const WIRELINE_HEAD = 'All wireline communications providers shall submit electronically a Notification to the Commission within 120 minutes of discovering that they have experienced on any facilities that they own, operate, lease, or otherwise utilize, an outage of at least 30 minutes duration that:';
const SPECIAL_FACILITY = 'Potentially affects a 911 special facility (as defined in § 4.5(e)) or potentially affects a 988 special facility (as defined in § 4.5(f)), in which case they also shall notify the affected facility';
const INITIAL = 'Not later than 72 hours after discovering the outage, the provider shall submit electronically an Initial Communications Outage Report to the Commission.';
const FINAL = 'Not later than 30 days after discovering the outage, the provider shall submit electronically a Final Communications Outage Report to the Commission.';

export const CLAUSES = {
  voip911: {
    clause: '47 CFR 4.9(g)(1)(i)',
    text: 'Within 240 minutes of discovering that they have experienced on any facilities that they own, operate, lease, or otherwise utilize, an outage of at least 30 minutes duration that potentially affects a 911 special facility (as defined in § 4.5(e)) or potentially affects a 988 special facility (as defined in § 4.5(f))',
  },
  voipUserMinutes: {
    clause: '47 CFR 4.9(g)(1)(ii)(A)',
    text: 'That potentially affects at least 900,000 user minutes of interconnected VoIP service and results in complete loss of service',
  },
  voipSpecialOffices: {
    clause: '47 CFR 4.9(g)(1)(ii)(B)',
    text: 'That potentially affects any special offices and facilities (in accordance with paragraphs § 4.5(a) through (d))',
  },
  voipFinal: {
    clause: '47 CFR 4.9(g)(2)',
    text: 'Not later than thirty days after discovering the outage, the provider shall submit electronically a Final Communications Outage Report to the Commission.',
  },
  cable: {
    head: CABLE_HEAD,
    userMinutes: { clause: '47 CFR 4.9(a)(1)', text: 'Potentially affects at least 900,000 user minutes of telephony service' },
    specialOffices: { clause: '47 CFR 4.9(a)(3)', text: 'Potentially affects any special offices and facilities (in accordance with paragraphs (a) through (d) of § 4.5)' },
    facility: { clause: '47 CFR 4.9(a)(4)', text: SPECIAL_FACILITY },
    initial: { clause: '47 CFR 4.9(a)', text: INITIAL },
    final: { clause: '47 CFR 4.9(a)', text: FINAL },
  },
  wireline: {
    head: WIRELINE_HEAD,
    userMinutes: { clause: '47 CFR 4.9(f)(1)', text: 'Potentially affects at least 900,000 user minutes of either telephony or paging' },
    specialOffices: { clause: '47 CFR 4.9(f)(3)', text: 'Potentially affects any special offices and facilities (in accordance with paragraphs (a) through (d) of § 4.5)' },
    facility: { clause: '47 CFR 4.9(f)(4)', text: SPECIAL_FACILITY },
    initial: { clause: '47 CFR 4.9(f)', text: INITIAL },
    final: { clause: '47 CFR 4.9(f)', text: FINAL },
  },
  psap911: {
    notice: {
      clause: '47 CFR 4.9(h)(4)',
      text: 'as soon as possible, but no later than within 30 minutes of discovering that they have experienced on any facilities that they own, operate, lease, or otherwise utilize, an outage that potentially affects a 911 special facility',
    },
    followup: {
      clause: '47 CFR 4.9(h)(5)',
      text: 'shall send the first follow-up notification to potentially affected 911 special facilities no later than two hours after the initial contact',
    },
    contact: {
      clause: '47 CFR 4.9(h)(1)',
      text: 'identify, maintain, and, on an annual basis, confirm current contact information appropriate for 911 outage notification for each 911 special facility',
    },
  },
  psap988: {
    notice: {
      clause: '47 CFR 4.9(i)(4)',
      text: 'as soon as possible, but no later than within 30 minutes of discovering that they have experienced on any facilities that they own, operate, lease, or otherwise utilize, an outage that potentially affects a 988 special facility',
    },
    followup: {
      clause: '47 CFR 4.9(i)(5)',
      text: 'shall send the first follow-up notification to potentially affected 988 special facilities no later than two hours after the initial contact',
    },
    contact: {
      clause: '47 CFR 4.9(i)(1)',
      text: 'identify, maintain, and, on an annual basis, confirm current contact information appropriate for outage notification for each 988 special facility',
    },
  },
  // 4.9(h)(2): the material information every PSAP notice carries.
  material: {
    clause: '47 CFR 4.9(h)(2)',
    text: 'must convey all available material information about the outage',
  },
  means: {
    clause: '47 CFR 4.9(h)(3)',
    text: 'must be transmitted by telephone and in writing via electronic means',
  },
};
