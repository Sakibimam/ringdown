// Jira REST helpers that need no network: key validation, JQL for a key list, ADF comment bodies.
const ISSUE_KEY = /^[A-Z][A-Z0-9_]*-\d+$/;

export function validIssueKeys(keys = []) {
  return [...new Set(keys.map((k) => String(k).trim().toUpperCase()).filter((k) => ISSUE_KEY.test(k)))];
}

export function jqlForKeys(keys) {
  const valid = validIssueKeys(keys);
  if (!valid.length) return null;
  // Keys are regex-validated above, so no JQL injection surface remains.
  return `key in (${valid.map((k) => `"${k}"`).join(', ')})`;
}

export function adf(text) {
  return {
    type: 'doc', version: 1,
    content: String(text).split('\n').filter(Boolean).map((line) => ({
      type: 'paragraph', content: [{ type: 'text', text: line }],
    })),
  };
}
