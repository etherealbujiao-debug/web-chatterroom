const path = require('node:path');

function connect(production, env) {
    if (production) {
        return require('mysql2/promise').createPool({
            host: env.DB_HOST || '127.0.0.1',
            port: Number(env.DB_PORT || 3306),
            user: env.DB_USER,
            password: env.DB_PASS,
            database: env.DB_NAME,
            charset: 'utf8mb4',
            connectionLimit: 10
        });
    }
    const { DatabaseSync } = require('node:sqlite');
    const sqlite = new DatabaseSync(path.resolve(__dirname, env.DB_FILE || 'data.db'));
    sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
    return {
        async execute(sql, params = []) {
            const stmt = sqlite.prepare(sql);
            if (/^\s*SELECT/i.test(sql)) return [stmt.all(...params)];
            const info = stmt.run(...params);
            return [{ insertId: Number(info.lastInsertRowid), affectedRows: info.changes }];
        },
        end: () => sqlite.close()
    };
}

async function initialize(db, production) {
    const id = production ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    const options = production ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    await db.execute(`CREATE TABLE IF NOT EXISTS users (
        id ${id}, username VARCHAR(32) UNIQUE NOT NULL, email VARCHAR(128) NOT NULL,
        password VARCHAR(255) NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )${options}`);
    await db.execute(`CREATE TABLE IF NOT EXISTS messages (
        id ${id}, username VARCHAR(32) NOT NULL, text VARCHAR(500) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )${options}`);
    await db.execute(`CREATE TABLE IF NOT EXISTS tracks (
        id ${id}, username VARCHAR(32) NOT NULL, name VARCHAR(255) NOT NULL,
        artist VARCHAR(255) DEFAULT '', filename VARCHAR(255) NOT NULL,
        original_name VARCHAR(255) NOT NULL, file_size BIGINT DEFAULT 0,
        cover_path VARCHAR(255), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )${options}`);
    await db.execute(`CREATE TABLE IF NOT EXISTS sessions (
        token_hash CHAR(64) PRIMARY KEY, user_id INT NOT NULL, expires BIGINT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )${options}`);
}

module.exports = { connect, initialize };
