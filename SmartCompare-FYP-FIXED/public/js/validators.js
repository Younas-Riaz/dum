// Input validation shared by the browser (live hints) and the server (lib/email.js imports this file).
// No Node / DOM APIs here on purpose.

export const KNOWN_DOMAINS = ['gmail.com', 'googlemail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'live.com', 'icloud.com', 'me.com', 'msn.com', 'aol.com', 'proton.me', 'protonmail.com', 'yandex.com', 'zoho.com', 'gmx.com', 'mail.com'];
const PROVIDERS = ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com'];

const TYPOS = {
  'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.con': 'gmail.com', 'gmil.com': 'gmail.com', 'gmaill.com': 'gmail.com',
  'gmail.cm': 'gmail.com', 'gnail.com': 'gmail.com', 'gmail.om': 'gmail.com', 'gmal.com': 'gmail.com', 'gemail.com': 'gmail.com', 'g-mail.com': 'gmail.com', 'gmail.comm': 'gmail.com', 'gmaii.com': 'gmail.com', 'gmeil.com': 'gmail.com', 'gimail.com': 'gmail.com',
  'yaho.com': 'yahoo.com', 'yahooo.com': 'yahoo.com', 'yhoo.com': 'yahoo.com', 'yahoo.co': 'yahoo.com', 'yahoo.con': 'yahoo.com', 'yaoo.com': 'yahoo.com',
  'hotmial.com': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'hotmail.co': 'hotmail.com', 'hotnail.com': 'hotmail.com', 'hotmail.con': 'hotmail.com',
  'outlok.com': 'outlook.com', 'outllok.com': 'outlook.com', 'outlook.co': 'outlook.com', 'outlook.con': 'outlook.com', 'iclod.com': 'icloud.com', 'icloud.co': 'icloud.com',
};
const DISPOSABLE = new Set(['mailinator.com', '10minutemail.com', 'guerrillamail.com', 'tempmail.com', 'temp-mail.org', 'yopmail.com', 'trashmail.com', 'sharklasers.com', 'throwawaymail.com', 'getnada.com', 'maildrop.cc', 'dispostable.com', 'fakeinbox.com']);

function lev(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

/** Gmail ignores dots and +tags: use this to stop duplicate accounts (a.b@gmail.com == ab@gmail.com) */
export function emailKey(email) {
  const [local, domain] = String(email).toLowerCase().split('@');
  if (!domain) return String(email).toLowerCase();
  if (domain === 'gmail.com' || domain === 'googlemail.com') return `${local.split('+')[0].replace(/\./g, '')}@gmail.com`;
  return `${local}@${domain}`;
}

/** Syntax check. Returns { ok, email, key, domain } or { ok:false, error, suggestion? } */
export function checkEmailSyntax(raw) {
  const email = String(raw ?? '').trim().toLowerCase();
  const bad = (error, extra = {}) => ({ ok: false, error, ...extra });
  if (!email) return bad('Enter your email address.');
  if (/\s/.test(email)) return bad('An email address cannot contain spaces.');
  if (email.length > 254) return bad('That email address is too long.');
  const at = email.indexOf('@');
  if (at < 0) return bad('An email address must contain @ (example: name@gmail.com).');
  if (at !== email.lastIndexOf('@')) return bad('An email address can contain only one @.');
  const local = email.slice(0, at), domain = email.slice(at + 1);
  if (!local) return bad('Write the part before @ (example: name@gmail.com).');
  if (!domain) return bad('Write the domain after @ (example: name@gmail.com).');
  if (local.length > 64) return bad('The part before @ is too long.');
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) return bad('The part before @ has characters that are not allowed.');
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return bad('The part before @ cannot start or end with a dot, or have two dots in a row.');
  if (!domain.includes('.')) return bad(`The domain must have a dot, like ${domain}.com`);
  const labels = domain.split('.');
  if (labels.some((l) => !/^(?!-)[a-z0-9-]{1,63}(?<!-)$/.test(l))) return bad('The domain after @ is not valid.');
  const tld = labels[labels.length - 1];
  if (!/^([a-z]{2,24}|xn--[a-z0-9-]{2,20})$/.test(tld)) return bad('The ending of the domain (like .com) is not valid.');

  if (TYPOS[domain]) return bad(`Did you mean ${local}@${TYPOS[domain]}?`, { suggestion: `${local}@${TYPOS[domain]}` });
  if (!KNOWN_DOMAINS.includes(domain)) {
    const near = PROVIDERS.find((p) => lev(domain, p) === 1 && Math.abs(domain.length - p.length) <= 1);
    if (near) return bad(`Did you mean ${local}@${near}?`, { suggestion: `${local}@${near}` });
  }
  if (DISPOSABLE.has(domain)) return bad('Temporary / disposable email addresses are not allowed. Use your real email.');

  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    const base = local.split('+')[0], letters = base.replace(/\./g, '');
    if (!/^[a-z0-9.]+$/.test(base)) return bad('A Gmail address can only use letters, numbers and dots before @gmail.com.');
    if (letters.length < 6 || letters.length > 30) return bad('A Gmail username must have 6 to 30 letters or numbers (dots do not count).');
  }
  return { ok: true, email, key: emailKey(email), domain };
}

const WEAK = new Set(['password', 'password1', 'password123', '12345678', '123456789', '1234567890', 'qwerty123', 'qwertyuiop', 'abc12345', 'iloveyou1', 'welcome1', 'admin1234', 'letmein123', 'pakistan123']);

/** Password policy: 8-100 characters, at least one letter and one number, not a common password */
export function checkPassword(pw) {
  const p = String(pw ?? '');
  const rules = { length: p.length >= 8, letter: /[A-Za-z]/.test(p), number: /\d/.test(p) };
  if (p.length > 100) return { ok: false, rules, error: 'Password is too long (max 100 characters).' };
  if (!rules.length) return { ok: false, rules, error: 'Password must be at least 8 characters.' };
  if (!rules.letter || !rules.number) return { ok: false, rules, error: 'Password must contain at least one letter and one number.' };
  if (WEAK.has(p.toLowerCase())) return { ok: false, rules, error: 'That password is too common. Choose a harder one.' };
  return { ok: true, rules };
}
