/**
 * shopping-master 后端服务
 *
 * 作用：
 *   1. 提供用户注册 / 登录接口（数据存进真正的 SQLite 数据库文件 db/shopping.db）
 *   2. 托管 dist 目录里的前端页面（替代原来的 npx serve -s dist）
 *
 * 运行：node server.js     或     npm start
 * 数据库文件：db/shopping.db（VSCode 安装 SQLite Viewer 扩展即可直接打开查看）
 */

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const { DatabaseSync } = require('node:sqlite');

const PORT = Number(process.env.PORT) || 8080;
const DIST_DIR = path.join(__dirname, 'dist');
const DB_DIR = path.join(__dirname, 'db');
const DB_FILE = path.join(DB_DIR, 'shopping.db');

/* ---------------------------- 数据库初始化 ---------------------------- */

fs.mkdirSync(DB_DIR, { recursive: true });

const db = new DatabaseSync(DB_FILE);

db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        username      TEXT    NOT NULL UNIQUE,
        password_hash TEXT    NOT NULL,
        salt          TEXT    NOT NULL,
        created_at    TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    -- 优惠券：面额、门槛、每人可用次数
    CREATE TABLE IF NOT EXISTS coupons (
        code           TEXT    PRIMARY KEY,
        amount         REAL    NOT NULL,
        min_amount     REAL    NOT NULL DEFAULT 0,
        per_user_limit INTEGER NOT NULL DEFAULT 1,
        enabled        INTEGER NOT NULL DEFAULT 1,
        remark         TEXT
    );

    -- 核销记录：同一账号同一张券只允许一条（唯一索引兜底）
    CREATE TABLE IF NOT EXISTS coupon_usages (
        id       INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT    NOT NULL,
        code     TEXT    NOT NULL,
        used_at  TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
        UNIQUE (username, code)
    );

    -- 订单
    CREATE TABLE IF NOT EXISTS orders (
        id             INTEGER PRIMARY KEY AUTOINCREMENT,
        order_no       TEXT    NOT NULL UNIQUE,
        username       TEXT    NOT NULL,
        address        TEXT    NOT NULL,
        recipient      TEXT    NOT NULL DEFAULT '',
        phone          TEXT    NOT NULL DEFAULT '',
        items_json     TEXT    NOT NULL,
        item_count     INTEGER NOT NULL,
        goods_amount   REAL    NOT NULL,
        discount       REAL    NOT NULL DEFAULT 0,
        coupon_code    TEXT,
        pay_amount     REAL    NOT NULL,
        -- shipping 运输中 / delivered 已送达 / returned 已退货
        status         TEXT    NOT NULL DEFAULT 'shipping',
        created_at     TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
        -- 下单 2 分钟后自动送达
        deliver_at     TEXT    NOT NULL,
        returned_at    TEXT,
        return_reason  TEXT,
        -- 退货时优惠券是否返还：本项目活动券一律不返还，固定 0
        coupon_returned INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders (username, id DESC);
`);

// 老库补列：CREATE TABLE IF NOT EXISTS 不会给已存在的表加列
const orderColumns = db.prepare('PRAGMA table_info(orders)').all().map(c => c.name);
if (!orderColumns.includes('recipient')) {
    db.exec("ALTER TABLE orders ADD COLUMN recipient TEXT NOT NULL DEFAULT ''");
}
if (!orderColumns.includes('phone')) {
    db.exec("ALTER TABLE orders ADD COLUMN phone TEXT NOT NULL DEFAULT ''");
}

// 初始优惠券（已存在则跳过，不会重复插入）
const seedCoupons = [
    // 优惠码       面额   最低消费  每人限用  备注
    ['wlgc2401', 500, 0, 1, '全场通用，无门槛'],
    ['NEW100', 100, 500, 1, '满 500 可用']
];
const insertCoupon = db.prepare(
    `INSERT OR IGNORE INTO coupons (code, amount, min_amount, per_user_limit, remark)
     VALUES (?, ?, ?, ?, ?)`
);
for (const c of seedCoupons) {
    insertCoupon.run(c[0], c[1], c[2], c[3], c[4]);
}

// 密码加盐哈希（不存明文，用 Node 自带的 scrypt）
function hashPassword(password, salt) {
    return crypto.scryptSync(password, salt, 64).toString('hex');
}

function safeEqual(a, b) {
    const ba = Buffer.from(a, 'hex');
    const bb = Buffer.from(b, 'hex');
    if (ba.length !== bb.length) return false;
    return crypto.timingSafeEqual(ba, bb);
}

/* ------------------------------- 接口层 ------------------------------- */

const app = express();
app.use(express.json());

// 注册
app.post('/api/register', (req, res) => {
    const username = String((req.body && req.body.username) || '').trim();
    const password = String((req.body && req.body.password) || '');

    if (!username || !password) {
        return res.status(400).json({ message: '账号或密码不能为空' });
    }
    if (username.length > 32 || password.length > 64) {
        return res.status(400).json({ message: '账号或密码长度超出限制' });
    }

    const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (exists) {
        return res.status(409).json({ message: '该账号已存在，请直接登录！' });
    }

    const salt = crypto.randomBytes(16).toString('hex');
    try {
        db.prepare(
            'INSERT INTO users (username, password_hash, salt) VALUES (?, ?, ?)'
        ).run(username, hashPassword(password, salt), salt);
    } catch (e) {
        // 并发下唯一索引冲突也走这里
        return res.status(409).json({ message: '该账号已存在，请直接登录！' });
    }

    res.json({ message: '注册成功，请前往登录！' });
});

// 登录
app.post('/api/login', (req, res) => {
    const username = String((req.body && req.body.username) || '').trim();
    const password = String((req.body && req.body.password) || '');

    if (!username || !password) {
        return res.status(400).json({ message: '账号或密码不能为空' });
    }

    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!user) {
        return res.status(404).json({ message: '账号不存在，请先注册！' });
    }

    if (!safeEqual(hashPassword(password, user.salt), user.password_hash)) {
        return res.status(401).json({ message: '密码错误' });
    }

    res.json({ message: '登陆成功', username: user.username });
});

// 已注册账号数量（方便演示 / 自测）
app.get('/api/stats', (req, res) => {
    const row = db.prepare('SELECT COUNT(*) AS total FROM users').get();
    res.json({ total: row.total });
});

/* ------------------------------ 优惠券 ------------------------------ */

// 校验优惠券：是否有效、是否满足门槛、该账号是否已用过
app.post('/api/coupon/check', (req, res) => {
    const username = String((req.body && req.body.username) || '').trim();
    const code = String((req.body && req.body.code) || '').trim();
    const total = Number((req.body && req.body.total) || 0);

    if (!username) {
        return res.status(401).json({ message: '请先登录后再使用优惠券' });
    }
    if (!code) {
        return res.status(400).json({ message: '请输入优惠码' });
    }

    const coupon = db.prepare('SELECT * FROM coupons WHERE code = ? AND enabled = 1').get(code);
    if (!coupon) {
        return res.status(404).json({ message: '优惠码不存在或已失效' });
    }

    if (total < coupon.min_amount) {
        return res.status(400).json({ message: `该优惠码需满 ¥${coupon.min_amount} 可用` });
    }

    const used = db.prepare(
        'SELECT COUNT(*) AS c FROM coupon_usages WHERE username = ? AND code = ?'
    ).get(username, code).c;

    if (used >= coupon.per_user_limit) {
        return res.status(409).json({ message: '该优惠码您已使用过，每个账号限用一次' });
    }

    res.json({
        code: coupon.code,
        amount: coupon.amount,
        remark: coupon.remark,
        remaining: coupon.per_user_limit - used
    });
});

// 核销优惠券（下单成功后调用，写入使用记录）
app.post('/api/coupon/redeem', (req, res) => {
    const username = String((req.body && req.body.username) || '').trim();
    const code = String((req.body && req.body.code) || '').trim();

    if (!username) {
        return res.status(401).json({ message: '请先登录' });
    }
    if (!code) {
        return res.status(400).json({ message: '优惠码不能为空' });
    }

    const coupon = db.prepare('SELECT * FROM coupons WHERE code = ? AND enabled = 1').get(code);
    if (!coupon) {
        return res.status(404).json({ message: '优惠码不存在或已失效' });
    }

    try {
        db.prepare('INSERT INTO coupon_usages (username, code) VALUES (?, ?)').run(username, code);
    } catch (e) {
        // UNIQUE(username, code) 冲突 = 已经用过
        return res.status(409).json({ message: '该优惠码您已使用过，每个账号限用一次' });
    }

    res.json({ message: '优惠券已核销' });
});

// 查询某账号的优惠券使用记录（演示用）
app.get('/api/coupon/usages', (req, res) => {
    const username = String(req.query.username || '').trim();
    if (!username) {
        return res.status(400).json({ message: '缺少 username 参数' });
    }
    const rows = db.prepare(
        'SELECT code, used_at FROM coupon_usages WHERE username = ? ORDER BY id DESC'
    ).all(username);
    res.json({ usages: rows });
});

/* -------------------------------- 订单 -------------------------------- */

// 下单后多久自动送达（秒）。演示用 2 分钟；改这一个值就能调整发货时效。
const DELIVER_DELAY_SECONDS = 120;

// 把已经到点的「运输中」订单落库为「已送达」。
// 查询时惰性执行即可，不用跑定时任务，服务重启也不丢状态。
function settleDeliveredOrders() {
    db.prepare(
        `UPDATE orders
            SET status = 'delivered'
          WHERE status = 'shipping'
            AND datetime('now', 'localtime') >= deliver_at`
    ).run();
}

// 订单行 -> 接口输出（解析商品明细、补上剩余送达秒数）
function formatOrder(row) {
    let items = [];
    try {
        items = JSON.parse(row.items_json);
    } catch (e) {
        items = [];
    }

    const remain = row.remain_seconds == null ? 0 : Number(row.remain_seconds);

    return {
        id: row.id,
        orderNo: row.order_no,
        recipient: row.recipient || '',
        phone: row.phone || '',
        address: row.address,
        items: items,
        itemCount: row.item_count,
        goodsAmount: row.goods_amount,
        discount: row.discount,
        couponCode: row.coupon_code || '',
        payAmount: row.pay_amount,
        status: row.status,
        createdAt: row.created_at,
        deliverAt: row.deliver_at,
        returnedAt: row.returned_at || '',
        returnReason: row.return_reason || '',
        couponReturned: !!row.coupon_returned,
        // 剩余送达秒数（已送达/已退货为 0）
        remainSeconds: row.status === 'shipping' ? Math.max(0, remain) : 0
    };
}

const ORDER_SELECT = `
    SELECT *,
           CAST(strftime('%s', deliver_at) AS INTEGER)
             - CAST(strftime('%s', 'now', 'localtime') AS INTEGER) AS remain_seconds
      FROM orders
`;

// 生成订单号：SO + 年月日时分秒 + 4 位随机数
function createOrderNo() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`
        + `${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
    return 'SO' + stamp + String(Math.floor(Math.random() * 9000) + 1000);
}

// 下单：写入订单 + 同一事务内核销优惠券
app.post('/api/orders', (req, res) => {
    const body = req.body || {};
    const username = String(body.username || '').trim();
    const address = String(body.address || '').trim();
    const recipient = String(body.recipient || '').trim();
    const phone = String(body.phone || '').trim();
    const couponCode = String(body.couponCode || '').trim();
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (!username) {
        return res.status(401).json({ message: '请先登录后再下单' });
    }
    if (!recipient) {
        return res.status(400).json({ message: '请填写收货人姓名' });
    }
    if (!/^1[3-9]\d{9}$/.test(phone)) {
        return res.status(400).json({ message: '请填写正确的 11 位手机号' });
    }
    if (!address) {
        return res.status(400).json({ message: '请先填写收货地址，否则无法结算' });
    }
    if (!rawItems.length) {
        return res.status(400).json({ message: '购物车为空，无法下单' });
    }

    // 整理商品明细（数量、单价做基础校验）
    const items = [];
    let goodsAmount = 0;
    let itemCount = 0;

    for (const it of rawItems) {
        const id = Number(it.id);
        const count = Number(it.count);
        const cost = Number(it.cost);
        if (!Number.isFinite(id) || !Number.isFinite(count) || count <= 0) {
            return res.status(400).json({ message: '商品数据有误，请刷新页面重试' });
        }
        if (!Number.isFinite(cost) || cost < 0) {
            return res.status(400).json({ message: '商品价格有误，请刷新页面重试' });
        }
        items.push({
            id: id,
            name: String(it.name || ''),
            image: String(it.image || ''),
            cost: cost,
            count: count
        });
        goodsAmount += cost * count;
        itemCount += count;
    }

    // 校验优惠券（不满足就整单失败，避免下了单又没优惠）
    let coupon = null;
    let discount = 0;

    if (couponCode) {
        coupon = db.prepare('SELECT * FROM coupons WHERE code = ? AND enabled = 1').get(couponCode);
        if (!coupon) {
            return res.status(404).json({ message: '优惠码不存在或已失效' });
        }
        if (goodsAmount < coupon.min_amount) {
            return res.status(400).json({ message: `该优惠码需满 ¥${coupon.min_amount} 可用` });
        }
        discount = Math.min(coupon.amount, goodsAmount);
    }

    const payAmount = Math.max(0, goodsAmount - discount);
    const orderNo = createOrderNo();

    db.exec('BEGIN IMMEDIATE');
    try {
        // 先核销券：靠 UNIQUE(username, code) 兜底，重复使用会抛错
        if (coupon) {
            try {
                db.prepare('INSERT INTO coupon_usages (username, code) VALUES (?, ?)')
                    .run(username, couponCode);
            } catch (e) {
                db.exec('ROLLBACK');
                return res.status(409).json({
                    message: '该优惠码您已使用过，每个账号限用一次'
                });
            }
        }

        db.prepare(
            `INSERT INTO orders
                (order_no, username, recipient, phone, address, items_json, item_count,
                 goods_amount, discount, coupon_code, pay_amount, status, deliver_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'shipping', datetime('now', 'localtime', ?))`
        ).run(
            orderNo,
            username,
            recipient,
            phone,
            address,
            JSON.stringify(items),
            itemCount,
            goodsAmount,
            discount,
            coupon ? couponCode : null,
            payAmount,
            `+${DELIVER_DELAY_SECONDS} seconds`
        );

        db.exec('COMMIT');
    } catch (e) {
        try { db.exec('ROLLBACK'); } catch (e2) { /* 忽略回滚异常 */ }
        return res.status(500).json({ message: '下单失败，请稍后重试' });
    }

    settleDeliveredOrders();
    const row = db.prepare(`${ORDER_SELECT} WHERE order_no = ?`).get(orderNo);
    const order = formatOrder(row);

    res.json({
        message: '下单成功',
        order: order,
        // 给前端做 2 分钟倒计时展示
        deliverDelaySeconds: DELIVER_DELAY_SECONDS
    });
});

// 订单列表（按下单时间倒序，只返回当前账号的订单）
app.get('/api/orders', (req, res) => {
    const username = String(req.query.username || '').trim();
    if (!username) {
        return res.status(401).json({ message: '请先登录' });
    }

    settleDeliveredOrders();

    const rows = db.prepare(`${ORDER_SELECT} WHERE username = ? ORDER BY id DESC`).all(username);
    res.json({
        orders: rows.map(formatOrder),
        deliverDelaySeconds: DELIVER_DELAY_SECONDS
    });
});

// 退货：优惠券不返还（活动券），退款按实付金额原路退回
app.post('/api/orders/:id/return', (req, res) => {
    const id = Number(req.params.id);
    const username = String((req.body && req.body.username) || '').trim();
    const reason = String((req.body && req.body.reason) || '').trim();

    if (!username) {
        return res.status(401).json({ message: '请先登录' });
    }
    if (!Number.isFinite(id)) {
        return res.status(400).json({ message: '订单号有误' });
    }
    if (!reason) {
        return res.status(400).json({ message: '请填写退货原因' });
    }

    settleDeliveredOrders();

    const order = db.prepare('SELECT * FROM orders WHERE id = ? AND username = ?').get(id, username);
    if (!order) {
        return res.status(404).json({ message: '订单不存在' });
    }
    if (order.status === 'returned') {
        return res.status(409).json({ message: '该订单已退货，请勿重复操作' });
    }

    db.prepare(
        `UPDATE orders
            SET status = 'returned',
                returned_at = datetime('now', 'localtime'),
                return_reason = ?,
                coupon_returned = 0
          WHERE id = ? AND username = ?`
    ).run(reason, id, username);

    const fresh = db.prepare(`${ORDER_SELECT} WHERE id = ?`).get(id);

    res.json({
        message: `退货成功，¥${order.pay_amount} 已按原支付方式退回`,
        order: formatOrder(fresh),
        couponReturned: false,
        couponTip: order.coupon_code ? '活动优惠券不可返还' : ''
    });
});

// 单个订单详情
app.get('/api/orders/:id', (req, res) => {
    const id = Number(req.params.id);
    const username = String(req.query.username || '').trim();
    if (!Number.isFinite(id) || !username) {
        return res.status(400).json({ message: '参数不完整' });
    }
    settleDeliveredOrders();
    const row = db.prepare(`${ORDER_SELECT} WHERE id = ? AND username = ?`).get(id, username);
    if (!row) {
        return res.status(404).json({ message: '订单不存在' });
    }
    res.json({ order: formatOrder(row) });
});

/* ------------------------------ 静态资源 ------------------------------ */

app.use(express.static(DIST_DIR, {
    index: false,
    setHeaders(res, filePath) {
        if (filePath.endsWith('.html')) {
            // 入口页不缓存，保证重新打包后能拿到新 hash 的 js/css
            res.setHeader('Cache-Control', 'no-cache');
        } else {
            // 其余资源文件名带 contenthash，可以长期缓存
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
    }
}));

// history 模式路由：非 /api 的未知路径一律回落到 index.html
app.get('*', (req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
});

const server = app.listen(PORT, () => {
    console.log(`服务已启动: http://localhost:${PORT}`);
    console.log(`数据库文件: ${DB_FILE}`);
});

// 端口被占用时给个能看懂的提示，而不是一堆堆栈
server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        console.error('');
        console.error(`启动失败：端口 ${PORT} 已经被别的程序占用了。`);
        console.error('常见原因：之前的 serve 或 node 服务没关掉。');
        console.error('');
        console.error(`查占用进程：  netstat -ano | findstr :${PORT}`);
        console.error('结束进程：    taskkill /PID <上面查到的PID> /F');
        console.error(`换端口启动：  $env:PORT=8081; npm start`);
        console.error('');
        process.exit(1);
    }
    throw err;
});
