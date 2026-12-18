const crypto = require('node:crypto');
const { promisify } = require('node:util');
const pbkdf2 = promisify(crypto.pbkdf2);
const scrypt = promisify(crypto.scrypt);
const lifetime = 3 * 86400000;
const digest = token => crypto.createHash('sha256').update(token).digest('hex');
const clean = value => typeof value === 'string' ? value.trim() : '';
const emailOf = body => clean(body.email).toLowerCase();
const validEmail = email => email.length <= 128 && /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email);
const fail = (res, message, status = 400) => res.status(status).json({ success: false, message });

async function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const key = await scrypt(password, salt, 64, { N: 32768, maxmem: 64 * 1024 * 1024 });
    return 'scrypt:' + salt + ':' + key.toString('hex');
}

async function checkPassword(password, stored) {
    const parts = stored.split(':');
    const [salt, hash] = parts.slice(-2);
    if (!salt || !/^[a-f0-9]{128}$/.test(hash)) return false;
    // 旧版 SQLite 和 MySQL 使用相同的 PBKDF2 密码格式。
    const actual = parts[0] === 'scrypt'
        ? await scrypt(password, salt, 64, { N: 32768, maxmem: 64 * 1024 * 1024 })
        : await pbkdf2(password, salt, 10000, 64, 'sha512');
    return crypto.timingSafeEqual(actual, Buffer.from(hash, 'hex'));
}

function createMailer(env) {
    return require('nodemailer').createTransport({
        host: env.SMTP_HOST, port: Number(env.SMTP_PORT || 587),
        secure: env.SMTP_SECURE === 'true', requireTLS: true,
        auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
        connectionTimeout: 12000, greetingTimeout: 12000, socketTimeout: 30000
    });
}

function installAuth(app, db, production, mailer, from) {
    const codes = new Map();
    const attempts = new Map();
    const cookie = production ? '__Host-music' : 'music_local';
    const options = { httpOnly: true, sameSite: 'lax', secure: production, path: '/' };
    const tokenHash = req => {
        const item = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(cookie + '='));
        return item && digest(item.slice(cookie.length + 1));
    };
    setInterval(() => {
        for (const map of [codes, attempts]) {
            for (const [key, record] of map) if (record.expires <= Date.now()) map.delete(key);
        }
        db.execute('DELETE FROM sessions WHERE expires <= ?', [Date.now()])
            .catch(() => console.error('会话清理失败'));
    }, 60000).unref();

    const route = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
    const guard = (req, res, next) => {
        if (!req.is('application/json')) return fail(res, '请提交 JSON', 415);
        const key = req.ip + ':' + req.path;
        let record = attempts.get(key);
        if (!record || record.expires <= Date.now()) {
            record = { count: 0, expires: Date.now() + 60000 };
            attempts.set(key, record);
        }
        if (++record.count > (req.path.endsWith('send-code') ? 6 : 20)) return fail(res, '请求过于频繁，请稍后重试', 429);
        next();
    };

    app.post('/api/send-code', guard, route(async (req, res) => {
        const email = emailOf(req.body);
        const purpose = req.body.purpose || 'register';
        if (!validEmail(email) || !['register', 'recover'].includes(purpose)) return fail(res, '请检查邮箱及验证码用途');
        const prev = codes.get(email);
        if (prev && Date.now() < prev.retryAt) return fail(res, '请在上次发送 60 秒后重试', 429);
        const code = String(crypto.randomInt(100000, 1000000));
        const entry = { purpose, retryAt: Date.now() + 60000, expires: Date.now() + 600000, remaining: 5 };
        codes.set(email, entry);
        if (mailer) {
            try {
                await mailer.sendMail({
                    from, to: { address: email }, subject: '音乐播放器邮箱验证',
                    text: (purpose === 'recover' ? '重置密码' : '注册账号') + '验证码：' + code + '，10 分钟内有效。'
                });
            } catch (err) {
                if (codes.get(email) === entry) codes.delete(email);
                console.error('邮件发送失败:', err.code, err.responseCode);
                return fail(res, '邮件发送失败，请稍后重试', 502);
            }
        } else if (production) {
            return fail(res, '邮件服务暂不可用', 503);
        }
        entry.code = code;
        res.json(mailer ? { success: true } : { success: true, localCode: code });
    }));

    function consume(email, purpose, code) {
        const entry = codes.get(email);
        if (!entry || entry.purpose !== purpose || !entry.code || entry.expires <= Date.now() || entry.remaining <= 0) return false;
        entry.remaining--;
        if (entry.code !== code) return false;
        entry.code = null;
        return true;
    }
    async function signIn(req, res, userId) {
        const token = crypto.randomBytes(32).toString('hex');
        const old = tokenHash(req);
        if (old) await db.execute('DELETE FROM sessions WHERE token_hash = ?', [old]);
        await db.execute('INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)',
            [digest(token), userId, Date.now() + lifetime]);
        res.cookie(cookie, token, { ...options, maxAge: lifetime });
        res.json({ success: true });
    }

    app.post('/api/register', guard, route(async (req, res) => {
        const username = clean(req.body.username);
        const email = emailOf(req.body);
        const { password, code } = req.body;
        if (username.length < 3 || username.length > 16 || !validEmail(email)) return fail(res, '请检查用户名和邮箱');
        if (typeof password !== 'string' || password.length < 6 || password.length > 256) return fail(res, '密码需 6 至 256 位');
        const [existing] = await db.execute('SELECT id FROM users WHERE username = ?', [username]);
        if (existing.length) return fail(res, '该用户名已被注册', 409);
        if (!consume(email, 'register', code)) return fail(res, '验证码错误或已过期');
        const [result] = await db.execute('INSERT INTO users (username, email, password) VALUES (?, ?, ?)',
            [username, email, await hashPassword(password)]);
        await signIn(req, res, result.insertId);
    }));

    app.post('/api/login', guard, route(async (req, res) => {
        const { password } = req.body;
        if (typeof password !== 'string' || !password || password.length > 1024) return fail(res, '请检查密码');
        const [rows] = await db.execute('SELECT id, password FROM users WHERE username = ?', [clean(req.body.username)]);
        if (!rows.length || !await checkPassword(password, rows[0].password)) return fail(res, '用户名或密码错误', 401);
        await signIn(req, res, rows[0].id);
    }));

    app.post('/api/recover', guard, route(async (req, res) => {
        const email = emailOf(req.body);
        const { newPassword, code } = req.body;
        if (typeof newPassword !== 'string' || newPassword.length < 6 || newPassword.length > 256) return fail(res, '密码需 6 至 256 位');
        const [rows] = await db.execute('SELECT id, email FROM users WHERE username = ?', [clean(req.body.username)]);
        if (!rows.length || rows[0].email.trim().toLowerCase() !== email || !consume(email, 'recover', code)) {
            return fail(res, '用户名、绑定邮箱或验证码不正确');
        }
        await db.execute('UPDATE users SET password = ? WHERE id = ?', [await hashPassword(newPassword), rows[0].id]);
        await db.execute('DELETE FROM sessions WHERE user_id = ?', [rows[0].id]);
        res.json({ success: true });
    }));

    app.post('/api/logout', route(async (req, res) => {
        const hash = tokenHash(req);
        if (hash) await db.execute('DELETE FROM sessions WHERE token_hash = ?', [hash]);
        res.clearCookie(cookie, options);
        res.json({ success: true });
    }));

    const requireUser = route(async (req, res, next) => {
        const hash = tokenHash(req);
        if (!hash) return fail(res, '请先登录', 401);
        const [rows] = await db.execute(
            'SELECT u.username FROM sessions s JOIN users u ON s.user_id = u.id WHERE s.token_hash = ? AND s.expires > ?',
            [hash, Date.now()]);
        if (!rows.length) return fail(res, '请重新登录', 401);
        req.username = rows[0].username;
        next();
    });
    app.use('/api', requireUser);
    app.get('/api/session', (req, res) => res.json({ username: req.username }));
    return requireUser;
}

module.exports = { createMailer, installAuth };
