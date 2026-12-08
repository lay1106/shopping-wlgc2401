// 用户账号数据库服务
// 依赖 Node 22.5+ 内置的 node:sqlite 模块，无需安装任何数据库软件
const path = require('path');
const crypto = require('crypto');
const express = require('express');

let DatabaseSync;
try {
    ({ DatabaseSync } = require('node:sqlite'));
} catch (e) {
    console.error('当前 Node 版本过低：node:sqlite 需要 Node 22.5 及以上版本');
    process.exit(1);
}

// 数据库文件固定在 server/data.db，首次启动自动创建
const db = new DatabaseSync(path.join(__dirname, 'data.db'));
db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL,
        created_at TEXT DEFAULT (datetime('now', 'localtime'))
    )
`);

// 密码不明文入库，统一 sha256 后存储
const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');

const app = express();
app.use(express.json());

// 注册接口
app.post('/api/register', (req, res) => {
    const { username, password } = req.body || {};
    if (!username || !password) {
        return res.status(400).json({ ok: false, message: '账号或密码不能为空' });
    }
    const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (exists) {
        return res.status(409).json({ ok: false, message: '该账号已被注册' });
    }
    db.prepare('INSERT INTO users (username, password) VALUES (?, ?)').run(username, sha256(password));
    res.json({ ok: true, message: '注册成功' });
});

// 登录接口：到数据库校验账号密码
app.post('/api/login', (req, res) => {
    const { username, password } = req.body || {};
    const user = db.prepare('SELECT id, username FROM users WHERE username = ? AND password = ?')
        .get(username, sha256(password || ''));
    if (!user) {
        return res.status(401).json({ ok: false, message: '账号或密码错误' });
    }
    res.json({ ok: true, message: '登录成功', username: user.username });
});

// ============ 收货地址 ============
db.exec(`
    CREATE TABLE IF NOT EXISTS addresses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        address TEXT NOT NULL,
        created_at TEXT DEFAULT (datetime('now', 'localtime'))
    )
`);

// 某用户的地址列表
app.get('/api/addresses', (req, res) => {
    const username = req.query.username || '';
    const list = db.prepare('SELECT id, name, phone, address FROM addresses WHERE username = ? ORDER BY id DESC')
        .all(username);
    res.json({ ok: true, list });
});

// 新增地址
app.post('/api/addresses', (req, res) => {
    const { username, name, phone, address } = req.body || {};
    if (!username || !name || !phone || !address) {
        return res.status(400).json({ ok: false, message: '收货人、电话、详细地址不能为空' });
    }
    const info = db.prepare('INSERT INTO addresses (username, name, phone, address) VALUES (?, ?, ?, ?)')
        .run(username, name, phone, address);
    res.json({ ok: true, id: Number(info.lastInsertRowid), message: '保存成功' });
});

// 删除地址
app.delete('/api/addresses/:id', (req, res) => {
    db.prepare('DELETE FROM addresses WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
});

// ============ 订单 ============
db.exec(`
    CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL,
        items TEXT NOT NULL,
        total_count INTEGER,
        product_amount REAL,
        promotion REAL,
        pay_amount REAL,
        receiver TEXT,
        phone TEXT,
        address TEXT,
        created_at TEXT DEFAULT (datetime('now', 'localtime'))
    )
`);

// 提交订单（含收货地址）
app.post('/api/orders', (req, res) => {
    const { username, items, totalCount, productAmount, promotion, payAmount, receiver, phone, address } = req.body || {};
    if (!username || !Array.isArray(items) || !items.length || !receiver || !phone || !address) {
        return res.status(400).json({ ok: false, message: '订单信息不完整' });
    }
    const info = db.prepare(`
        INSERT INTO orders (username, items, total_count, product_amount, promotion, pay_amount, receiver, phone, address)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(username, JSON.stringify(items), totalCount || 0, productAmount || 0,
           promotion || 0, payAmount || 0, receiver, phone, address);
    res.json({ ok: true, orderId: Number(info.lastInsertRowid), message: '下单成功' });
});

// 某用户的订单列表
app.get('/api/orders', (req, res) => {
    const username = req.query.username || '';
    const rows = db.prepare('SELECT * FROM orders WHERE username = ? ORDER BY id DESC').all(username);
    const list = rows.map(r => Object.assign({}, r, { items: JSON.parse(r.items || '[]') }));
    res.json({ ok: true, list });
});

const PORT = 3000;
app.listen(PORT, () => {
    console.log(`用户数据库服务已启动: http://localhost:${PORT}（数据库文件: server/data.db）`);
});
