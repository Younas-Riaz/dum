// Server-side email validation = shared syntax rules + a DNS check that the domain can really receive mail.
import dns from 'node:dns/promises';
import { checkEmailSyntax, KNOWN_DOMAINS } from '../public/js/validators.js';

export { checkEmailSyntax, checkPassword, emailKey } from '../public/js/validators.js';

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('timeout'), { code: 'ETIMEOUT' })), ms))]);
const NO_SUCH = new Set(['ENOTFOUND', 'ENODATA']);

/** true = can receive mail, false = domain does not exist / has no mail server, null = could not check */
export async function domainCanReceiveMail(domain) {
  if (KNOWN_DOMAINS.includes(domain)) return true;
  try {
    const mx = await withTimeout(dns.resolveMx(domain), 2500);
    if (mx?.length) return true;
  } catch (e) {
    if (!NO_SUCH.has(e.code)) return null;                       // timeout / DNS down: do not block the user
  }
  try {                                                          // RFC 5321: a domain without MX may use its A record
    const a = await withTimeout(dns.resolve4(domain), 2500);
    return a.length > 0;
  } catch (e) { return NO_SUCH.has(e.code) ? false : null; }
}

export async function checkEmail(raw, { mx = false } = {}) {
  const r = checkEmailSyntax(raw);
  if (!r.ok || !mx) return r;
  const ok = await domainCanReceiveMail(r.domain);
  if (ok === false) return { ok: false, error: `The domain @${r.domain} cannot receive email. Check the spelling.` };
  return r;
}
