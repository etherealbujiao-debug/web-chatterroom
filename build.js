const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const pkg = require('./package.json');
const common = [
    'server.js', 'database.js', 'auth.js', 'package-lock.json', 'index.html', 'demo.html',
    'player.html', 'css/index.css', 'css/player.css', 'left.png', 'README.md',
    '部署指南-SQLite.md', '部署指南.md'
];

const dest = path.join(__dirname, 'dist');
fs.mkdirSync(dest, { recursive: true });
for (const edition of ['local', 'production']) {
    // 每次使用空目录和明确的文件清单，避免打入上次运行遗留的配置、账户或媒体文件。
    const staging = fs.mkdtempSync(path.join(dest, 'build-'));
    const files = common.concat(edition === 'local'
        ? ['start-local.cmd', '.env.local.example']
        : ['.env.example']);
    for (const file of files) {
        const target = path.join(staging, file);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(path.join(__dirname, file), target);
    }
    const manifest = { ...pkg, edition, scripts: { start: 'node server.js' } };
    fs.writeFileSync(path.join(staging, 'package.json'), JSON.stringify(manifest, null, 2) + '\n');
    const archive = path.join(dest, 'music-' + edition + '.tar.gz');
    execFileSync('tar', ['-czf', archive, '-C', staging, '.']);
    console.log(archive);
    // Windows 自带的 bsdtar 可以直接生成资源管理器能解压的 ZIP。
    if (edition === 'local' && process.platform === 'win32') {
        const zip = path.join(dest, 'music-local.zip');
        execFileSync('tar', ['-a', '-cf', zip, '--options', 'zip:hdrcharset=UTF-8', '-C', staging, '.']);
        console.log(zip);
    }
    fs.rmSync(staging, { recursive: true });
}
