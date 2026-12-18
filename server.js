const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const express = require('express');
const multer = require('multer');
const { connect, initialize } = require('./database');
const { createMailer, installAuth } = require('./auth');

const edition = require('./package.json').edition;
const production = edition ? edition === 'production' :
    process.argv.includes('--production') || (!process.argv.includes('--local') && process.env.NODE_ENV === 'production');
const profile = production ? 'production' : 'local';
require('dotenv').config({ path: path.join(__dirname, '.env.' + profile) });
const env = process.env;
const port = Number(env.PORT || 3000);
const uploads = path.resolve(__dirname, env.UPLOADS_DIR || 'uploads');
const covers = path.join(uploads, 'covers');

function validate() {
    if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('PORT 配置无效');
    const required = production ? ['DB_NAME', 'DB_USER', 'DB_PASS'] : [];
    if (production || env.SMTP_HOST || env.SMTP_USER || env.SMTP_PASS) {
        required.push('SMTP_HOST', 'SMTP_USER', 'SMTP_PASS');
    }
    const missing = required.filter(key => !env[key]?.trim());
    if (missing.length) throw Error('.env.' + profile + ' 缺少配置: ' + missing.join(', '));
    if (env.SMTP_HOST) {
        const secure = env.SMTP_SECURE === 'true';
        const smtpPort = Number(env.SMTP_PORT || 587);
        if ((smtpPort === 587 && secure) || (smtpPort === 465 && !secure)) {
            throw Error('请使用 587 + SMTP_SECURE=false 或 465 + SMTP_SECURE=true');
        }
    }
}

const app = express();
app.disable('x-powered-by');
if (production) app.set('trust proxy', 'loopback');
app.use((req, res, next) => {
    if (!production && !['localhost', '127.0.0.1'].includes(req.hostname)) return res.sendStatus(403);
    res.set('X-Content-Type-Options', 'nosniff');
    if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store');
    next();
});
app.use(express.json({ limit: '16kb' }));

// 只提供前端需要的文件，不能把整个项目目录交给 express.static。
for (const file of ['index.html', 'player.html', 'demo.html', 'left.png', 'css/index.css', 'css/player.css']) {
    app.get('/' + file, (req, res) => res.sendFile(path.join(__dirname, file)));
}
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/jsmediatags.min.js', (req, res) => res.sendFile(path.join(__dirname, 'node_modules/jsmediatags/dist/jsmediatags.min.js')));

const audioExt = new Set(['.flac','.mp3','.wav','.ogg','.aac','.m4a','.wma']);
const coverExt = new Set(['.jpg','.jpeg','.png','.webp','.gif']);
const files = fs.readdirSync(__dirname, { withFileTypes: true })
    .filter(entry => entry.isFile() && !entry.name.startsWith('.')).map(entry => entry.name);
const media = new Set();
const defaults = files.filter(file => audioExt.has(path.extname(file).toLowerCase()))
    .sort((a, b) => a.localeCompare(b, 'zh-CN')).map((file, i) => {
        const name = path.parse(file).name;
        const cover = files.find(item => path.parse(item).name === name && coverExt.has(path.extname(item).toLowerCase()));
        media.add(file);
        if (cover) media.add(cover);
        if (files.includes(name + '.lrc')) media.add(name + '.lrc');
        return { id: 'default_' + i, name, isDefault: true, artist: '', url: '/' + encodeURIComponent(file),
            coverUrl: cover ? '/' + encodeURIComponent(cover) : null };
    });
const upload = multer({
    storage: multer.diskStorage({
        destination: (req, file, cb) => cb(null, file.fieldname === 'audio' ? uploads : covers),
        filename: (req, file, cb) => cb(null, crypto.randomUUID() + path.extname(file.originalname).toLowerCase())
    }),
    limits: { files: 2, fields: 4, fileSize: 500 * 1024 * 1024, fieldSize: 4096 },
    fileFilter(req, file, cb) {
        const allowed = file.fieldname === 'audio' ? audioExt : coverExt;
        if (!allowed.has(path.extname(file.originalname).toLowerCase())) return cb(new Error('不支持的文件类型'));
        cb(null, true);
    }
}).fields([{ name: 'audio', maxCount: 1 }, { name: 'cover', maxCount: 1 }]);

function discard(files) {
    for (const file of files.filter(Boolean)) {
        fs.unlink(file, err => { if (err && err.code !== 'ENOENT') console.error('文件清理失败:', err.code); });
    }
}

function fmtTime(value) {
    const date = value instanceof Date ? value : new Date(value.replace(' ', 'T') + 'Z');
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
}

function installLibrary(db, requireUser) {
    app.use('/uploads', requireUser, express.static(uploads, { index: false, redirect: false }));
    app.get('/:file', (req, res, next) => {
        if (!media.has(req.params.file)) return next();
        requireUser(req, res, () => res.sendFile(path.join(__dirname, req.params.file)));
    });

    app.get('/api/messages', async (req, res) => {
        const since = parseInt(req.query.since) || 0;
        try {
            let rows;
            if (since > 0) {
                [rows] = await db.execute(
                    'SELECT id, username, text, created_at FROM messages WHERE id > ? ORDER BY id ASC LIMIT 200',
                    [since]
                );
            } else {
                [rows] = await db.execute(
                    'SELECT id, username, text, created_at FROM messages ORDER BY id DESC LIMIT 100'
                );
                rows.reverse();
            }
            const messages = rows.map(r => ({
                id: r.id,
                username: r.username,
                text: r.text,
                time: fmtTime(r.created_at),
            }));
            res.json({ messages });
        } catch (err) {
            res.status(500).json({ error: '获取消息失败' });
        }
    });
    
    app.post('/api/messages', async (req, res) => {
        const username = req.username;
        const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
        if (!username || !text || text.length > 500) {
            return res.status(400).json({ error: '参数无效' });
        }
        try {
            const [result] = await db.execute(
                'INSERT INTO messages (username, text) VALUES (?, ?)',
                [username, text]
            );
            // 保留最近 2000 条
            await db.execute('DELETE FROM messages WHERE id < ?', [result.insertId - 2000]);
            res.json({ success: true, message: { id: result.insertId } });
        } catch (err) {
            res.status(500).json({ error: '发送失败' });
        }
    });

    app.post('/api/tracks/upload', upload, async (req, res) => {
        const audio = req.files?.audio?.[0];
        const cover = req.files?.cover?.[0];
        if (!audio?.size || cover?.size > 10 * 1024 * 1024) {
            discard([audio?.path, cover?.path]);
            return res.status(400).json({ success: false, message: '请选择音频，封面不能超过 10 MB' });
        }
        const name = String(req.body.name || path.parse(audio.originalname).name).slice(0, 255);
        const artist = String(req.body.artist || '').slice(0, 255);
        const coverUrl = cover ? '/uploads/covers/' + cover.filename : null;
        try {
            const [result] = await db.execute(
                'INSERT INTO tracks (username, name, artist, filename, original_name, file_size, cover_path) VALUES (?,?,?,?,?,?,?)',
                [req.username, name, artist, audio.filename, audio.originalname.slice(0,255), audio.size, coverUrl]
            );
            res.json({ success: true, track: { id: 'srv_' + result.insertId, name, artist, isDefault: false,
                url: '/uploads/' + audio.filename, coverUrl, uploader: req.username } });
        } catch (err) {
            discard([audio.path, cover?.path]);
            res.status(500).json({ success: false, message: '上传失败' });
        }
    });

    app.get('/api/tracks', async (req, res) => {
        try {
            const [rows] = await db.execute(
                'SELECT id, username, name, artist, filename, original_name, file_size, cover_path, created_at FROM tracks ORDER BY created_at DESC'
            );
            const tracks = rows.map(r => ({
                id: 'srv_' + r.id,
                name: r.name,
                artist: r.artist || '',
                isDefault: false,
                url: '/uploads/' + r.filename,
                coverUrl: r.cover_path || null,
                uploader: r.username,
            }));
            res.json({ tracks, defaults });
        } catch (err) {
            res.status(500).json({ error: '获取列表失败' });
        }
    });

    app.delete('/api/tracks/:id', async (req, res, next) => {
        const id = Number(req.params.id.replace(/^srv_/, ''));
        if (!Number.isSafeInteger(id) || id < 1) return res.sendStatus(400);
        try {
            const [rows] = await db.execute('SELECT username, filename, cover_path FROM tracks WHERE id = ?', [id]);
            const track = rows[0];
            if (!track || track.username !== req.username) {
                return res.status(403).json({ success: false, message: '只能删除自己上传的歌曲' });
            }
            await db.execute('DELETE FROM tracks WHERE id = ? AND username = ?', [id, req.username]);
            discard([path.join(uploads, path.basename(track.filename)),
                track.cover_path && path.join(covers, path.basename(track.cover_path))]);
            res.json({ success: true });
        } catch (err) { next(err); }
    });
}

async function start() {
    validate();
    const db = connect(production, env);
    await initialize(db, production);
    fs.mkdirSync(covers, { recursive: true });
    const mailer = env.SMTP_HOST ? createMailer(env) : null;
    const requireUser = installAuth(app, db, production, mailer, env.SMTP_FROM || env.SMTP_USER);
    installLibrary(db, requireUser);
    app.use((err, req, res, next) => {
        if (res.headersSent) return next(err);
        console.error('请求失败:', err.code || err.name);
        const status = err instanceof multer.MulterError ? 413 : err.status || 500;
        res.status(status).json({ success: false, message: status === 413 ? '文件过大或数量超限' : '请求失败，请检查输入或文件格式' });
    });
    const server = app.listen(port, '127.0.0.1', () => {
        console.log(profile + ' / ' + (production ? 'MySQL' : 'SQLite') + ' / ' + (mailer ? 'SMTP' : '本地测试验证码'));
        console.log('http://127.0.0.1:' + server.address().port);
    });
    server.on('error', err => {
        console.error('启动失败:', err.code);
        process.exit(1);
    });
}

start().catch(err => {
    console.error('启动失败:', err.code || err.message);
    process.exit(1);
});
