import { hashPassword, verifyPassword, setAuthCookie, clearAuthCookie, publicUser, requireUser } from '../auth.js';
import { HttpError, str, rateLimit, now, isDuplicate } from '../util.js';
import { checkEmail, checkEmailSyntax, checkPassword } from '../email.js';

export default function reg(route) {
  route('POST', '/auth/signup', async (c) => {
    rateLimit(`signup:${c.ip}`, 10, 3600_000);
    const b = await c.body();
    const name = str(b.name, 80), password = String(b.password || '');
    if (name.length < 2) throw new HttpError(400, 'Please enter your name.', { field: 'name' });
    const em = await checkEmail(b.email, { mx: true });                      // syntax + Gmail rules + typo check + the domain can receive mail
    if (!em.ok) throw new HttpError(400, em.error, { field: 'email', suggestion: em.suggestion });
    const pw = checkPassword(password);
    if (!pw.ok) throw new HttpError(400, pw.error, { field: 'password' });
    if ((await c.db.list('users', { email_key: em.key })).length) throw new HttpError(409, 'An account with this email already exists. Try logging in.', { field: 'email' });
    let user;
    try { user = await c.db.insert('users', { name, email: em.email, email_key: em.key, password: await hashPassword(password), role: 'user', plan: 'free', is_active: true, last_login: now() }); }
    catch (e) { if (isDuplicate(e)) throw new HttpError(409, 'An account with this email already exists. Try logging in.', { field: 'email' }); throw e; }
    await c.db.insert('notifications', { user_id: user.id, type: 'system', title: 'Welcome to SmartCompare!', message: 'Start comparing products and find the best deals.', link: '/compare', is_read: false });
    setAuthCookie(c.res, c.req, user.id);
    return { user: publicUser(user) };
  });

  route('POST', '/auth/login', async (c) => {
    const b = await c.body();
    const password = String(b.password || '');
    const em = checkEmailSyntax(b.email);
    if (!em.ok) throw new HttpError(400, em.error, { field: 'email', suggestion: em.suggestion });
    rateLimit(`login:${c.ip}:${em.key}`, 8, 900_000);
    const user = (await c.db.list('users', { email_key: em.key }))[0];
    if (!user || !(await verifyPassword(password, user.password))) throw new HttpError(401, 'Incorrect email or password.');
    if (!user.is_active) throw new HttpError(403, 'This account has been disabled. Please contact support.');
    await c.db.update('users', user.id, { last_login: now() });
    setAuthCookie(c.res, c.req, user.id);
    return { user: publicUser({ ...user, last_login: now() }) };
  });

  route('POST', '/auth/logout', async (c) => { clearAuthCookie(c.res, c.req); return { ok: true }; });

  route('GET', '/auth/me', async (c) => {
    if (!c.user) return { user: null };
    const [favs, unread] = await Promise.all([c.db.list('favorites', { user_id: c.user.id }), c.db.list('notifications', { user_id: c.user.id, is_read: false })]);
    return { user: publicUser(c.user), favorites: favs.map((f) => f.product_id), unread: unread.length };
  });

  route('PUT', '/auth/profile', async (c) => {
    requireUser(c);
    const name = str((await c.body()).name, 80);
    if (name.length < 2) throw new HttpError(400, 'Please enter your name.');
    return { user: publicUser(await c.db.update('users', c.user.id, { name })) };
  });

  route('POST', '/auth/password', async (c) => {
    requireUser(c);
    rateLimit(`pw:${c.user.id}`, 6, 900_000);
    const b = await c.body();
    if (!(await verifyPassword(String(b.current || ''), c.user.password))) throw new HttpError(400, 'Your current password is incorrect.');
    const chk = checkPassword(String(b.next || ''));
    if (!chk.ok) throw new HttpError(400, chk.error);
    const next = String(b.next);
    await c.db.update('users', c.user.id, { password: await hashPassword(next) });
    return { ok: true };
  });
}
