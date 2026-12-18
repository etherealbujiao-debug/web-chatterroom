const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { once } = require('node:events');
const { installAuth } = require('../auth');
const express = require('express');

const root = path.resolve(__dirname, '..');
const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PORT: '0' };
for (const key of ['DB_NAME','DB_USER','DB_PASS','SMTP_HOST','SMTP_USER','SMTP_PASS']) env[key] = '';

test('生产版缺少必要配置时拒绝启动', () => {
    const result = spawnSync(process.execPath, ['server.js', '--production'], { cwd: root, env, encoding: 'utf8', timeout: 10000 });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /DB_PASS.*SMTP_PASS/);
});

test('模拟邮件服务失败和成功，两种生产响应均不泄露验证码', async t => {
    const app = express();
    app.use(express.json());
    let mail;
    const sender = { async sendMail(message) {
        if (!mail) { mail = message; throw Error('test'); }
        mail = message;
    } };
    installAuth(app, {}, true, sender, 'test@example.org');
    const server = app.listen(0, '127.0.0.1');
    t.after(() => server.close());
    await once(server, 'listening');
    for (const status of [502, 200]) {
        const r = await fetch('http://127.0.0.1:' + server.address().port + '/api/send-code', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'a@example.org' })
        });
        assert.equal(r.status, status);
        assert.doesNotMatch(await r.text(), /\d{6}|localCode|demo/);
        assert.match(mail.text, /\d{6}/);
    }
});

test('本地双用户注册、登录、聊天、文件、Range、退出与找回密码', async t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'music-test-'));
    const processEnv = { ...env, DB_FILE: path.join(dir, 'data.db'), UPLOADS_DIR: path.join(dir, 'uploads') };
    const child = spawn(process.execPath, ['server.js', '--local'], { cwd: root, env: processEnv });
    t.after(async () => {
        if (child.exitCode === null && child.signalCode === null) {
            const closed = once(child, 'close');
            child.kill();
            await closed;
        }
        fs.rmSync(dir, { recursive: true, maxRetries: 3 });
    });
    let errors = '';
    child.stderr.on('data', chunk => { errors += chunk; });
    const base = await new Promise((resolve, reject) => {
        child.stdout.on('data', chunk => {
            const match = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/);
            if (match) resolve(match[0]);
        });
        child.on('exit', () => reject(Error(errors)));
        child.on('error', reject);
    });
    async function post(url, body, cookie = '', status = 200) {
        const r = await fetch(base + '/api/' + url, {
            method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body)
        });
        const result = await r.json();
        assert.equal(r.status, status, url + ': ' + JSON.stringify(result));
        return { ...result, cookie: r.headers.get('set-cookie')?.split(';')[0] };
    }
    const first = { username: 'alice', email: 'a@example.org', password: 'local-test' };
    for (const file of ['data.db', '.env', 'server.js', 'server.js.mysql.bak', 'package.json']) {
        assert.equal((await fetch(base + '/' + file)).status, 404, file);
    }
    for (const file of ['','player.html','css/player.css','jsmediatags.min.js']) {
        assert.equal((await fetch(base + '/' + file)).status, 200, file);
    }
    await post('register', first, '', 400);
    const a = await post('send-code', first);
    await post('send-code', first, '', 429);
    const alice = (await post('register', { ...first, code: a.localCode })).cookie;
    assert.ok(alice);
    await post('register', { ...first, username: 'other', code: a.localCode }, '', 400);
    const second = { ...first, username: 'bob', email: 'b@example.org' };
    const b = await post('send-code', second);
    const bob = (await post('register', { ...second, code: b.localCode })).cookie;
    await post('messages', { username: 'bob', text: '测试' }, alice);
    const read = (endpoint, cookie) => fetch(base + endpoint, { headers: { cookie } });
    const inbox = await (await read('/api/messages', bob)).json();
    assert.equal(inbox.messages[0].username, 'alice');
    assert.equal(inbox.messages[0].text, '测试');
    const form = new FormData();
    form.append('audio', new Blob(['abcdefgh']), 'demo.flac');
    form.append('cover', new Blob(['image']), 'cover.jpg');
    form.append('name', '我的测试');
    const uploaded = await fetch(base + '/api/tracks/upload', { method: 'POST', headers: { cookie: alice }, body: form });
    const { track } = await uploaded.json();
    assert.equal(track.name, '我的测试');
    const library = await (await read('/api/tracks', bob)).json();
    assert.equal(library.tracks[0].id, track.id);
    assert.equal((await read(track.coverUrl, bob)).status, 200);
    for (const url of [track.url, ...library.defaults.map(d => d.url)]) {
        const response = await fetch(base + url, { headers: { cookie: bob, range: 'bytes=0-3' } });
        assert.equal(response.status, 206);
        assert.equal((await response.arrayBuffer()).byteLength, 4);
    }
    const del = cookie => fetch(base + '/api/tracks/' + track.id, { method: 'DELETE', headers: { cookie } });
    assert.equal((await del(bob)).status, 403);
    assert.equal((await del(alice)).status, 200);
    await post('logout', {}, alice);
    assert.equal((await read('/api/messages', alice)).status, 401);
    assert.ok((await post('login', first)).cookie);
    await post('recover', { ...first, newPassword: 'password' }, '', 400);
    const recovery = { ...first, email: 'c@example.org', username: 'carol' };
    const { DatabaseSync } = require('node:sqlite');
    const sqlite = new DatabaseSync(processEnv.DB_FILE);
    sqlite.prepare('INSERT INTO users (username,email,password) VALUES (?,?,?)').run(recovery.username, recovery.email, '-');
    sqlite.close();
    const reset = await post('send-code', { ...recovery, purpose: 'recover' });
    await post('recover', { ...recovery, newPassword: recovery.password, code: reset.localCode });
    assert.ok((await post('login', recovery)).cookie);
});
