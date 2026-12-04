// Redaction hides a secret's value while keeping the fact that it exists (the
// key name and the value's length). The Toolbar, Agent tools and Debug bundle
// all go through here, so no Plugin re-implements it.
export const DEFAULT_REDACTION_PATTERN = /token|secret|password|auth|session|jwt|key/i;

/** Whether the value stored under `key` must be Redacted. */
export function isRedacted(key: string, pattern: RegExp = DEFAULT_REDACTION_PATTERN): boolean {
  // Global and sticky patterns carry `lastIndex` between calls; reset so the
  // answer depends only on the key.
  pattern.lastIndex = 0;
  const hit = pattern.test(key);
  pattern.lastIndex = 0;
  return hit;
}

/** The hidden form of a value: its length only, never its content. */
export const redactedForm = (value: string): string => `[redacted: ${value.length} chars]`;

/** `value` unchanged, or its hidden form when `key` is Redacted. */
export function redact(key: string, value: string, pattern?: RegExp): string {
  return isRedacted(key, pattern) ? redactedForm(value) : value;
}

const JWT = /\beyJ[\w-]+\.[\w-]+\.[\w-]*/g;
const CREDENTIAL = /\b(Bearer|Basic)(\s+)(?=[\w.~+/-]*[\d.])([\w.~+/-]{8,}=*)/gi;
// `name=value`, `name: value` and `"name":"value"`. The lookbehind starts a
// match only at the start of a name, which keeps long messages fast.
const ASSIGNMENT =
  /(?<![\w.-])([\w.-]*?(?:token|secret|password|auth|session|jwt|key)[\w.-]*)(["']?\s*[:=]\s*)("[^"\n]*"|'[^'\n]*'|[^\s"'`,;&{}()<>[\]]+)/gi;

/**
 * Free text, such as a console message, with the parts that look secret
 * Redacted: JWTs, `Bearer` and `Basic` credentials, and values assigned to a
 * name that looks secret.
 */
export function redactText(value: string): string {
  return value
    .replace(JWT, (jwt) => redactedForm(jwt))
    .replace(CREDENTIAL, (_, scheme: string, space: string, secret: string) => `${scheme}${space}${redactedForm(secret)}`)
    .replace(ASSIGNMENT, (match, name: string, separator: string, raw: string) => {
      if (raw.includes("[redacted:") || /^(Bearer|Basic)$/i.test(raw)) return match;
      const quote = /^["']/.test(raw) ? raw[0] : "";
      const secret = quote ? raw.slice(1, -1) : raw;
      if (!secret) return match;
      // After a bare colon the value may be prose (`auth: failed`) or a source
      // position (`auth.ts:12:5`), so it has to look like a secret.
      if (!quote && !separator.includes("=") && (secret.length < 8 || !/\d/.test(secret) || /^[\d:.]+$/.test(secret))) {
        return match;
      }
      return `${name}${separator}${quote}${redactedForm(secret)}${quote}`;
    });
}
