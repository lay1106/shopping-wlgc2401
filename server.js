/**
 * shopping-master 后端服务
 *
 * 作用：
 *   1. 用户注册 / 登录（角色：买家 buyer / 卖家 seller），登录后签发 session token
 *   2. 商品、优惠券、订单、库存、卖家后台等全部业务接口（SQLite: db/shopping.db）
 *   3. 托管 dist 前端页面、src/images 商品图片
 *
 * 运行：node server.js     或     npm start
 * 数据库文件：db/shopping.db（VSCode 安装 SQLite Viewer 扩展即可直接打开查看）
 */

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const seedProducts = require('./seed-products');

const PORT = Number(process.env.PORT) || 8080;
const DIST_DIR = path.join(__dirname, 'dist');
const IMAGE_DIR = path.join(__dirname, 'src', 'images');
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const DB_DIR = path.join(__dirname, 'db');
const DB_FILE = path.join(DB_DIR, 'shopping.db');

// 卖家发货后多久自动送达（秒）。演示用 2 分钟；改这一个值就能调整送达时效。
const DELIVER_DELAY_SECONDS = 120;
// 下单后卖家多久没发货就由系统自动发货（秒）。演示用 5 分钟，给卖家留足手动发货时间，超时也不至于让买家一直卡在「待发货」。
const AUTO_SHIP_DELAY_SECONDS = Math.max(5, Number(process.env.AUTO_SHIP_DELAY_SECONDS) || 300);
// 系统自动发货时写入的物流公司名，同时用于前端识别「系统自动发货」订单
const AUTO_SHIP_CARRIER = '平台自动发货';
// 登录 token 有效期（秒）：24 小时，过期后需要重新登录
const TOKEN_TTL_SECONDS = 24 * 3600;
// 待付款订单的支付时限（秒）：超过后系统自动取消并回补库存与销量。演示用 30 分钟。
const PAY_TIMEOUT_SECONDS = Math.max(60, Number(process.env.PAY_TIMEOUT_SECONDS) || 1800);

/* ---------------------------- 数据库初始化 ---------------------------- */

fs.mkdirSync(DB_DIR, { recursive: true });

const db = new DatabaseSync(DB_FILE);
// 开启 SQLite 外键约束（新表 product_images 等通过 FOREIGN KEY 级联维护引用完整性）
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        username      TEXT    NOT NULL UNIQUE,
        password_hash TEXT    NOT NULL,
        salt          TEXT    NOT NULL,
        -- 角色：buyer 买家 / seller 卖家
        role          TEXT    NOT NULL DEFAULT 'buyer',
        -- 店铺名称（卖家账号展示用；新注册卖家默认「账号名的小店」）
        shop_name     TEXT    NOT NULL DEFAULT '',
        -- 个人资料：邮箱、手机号、头像地址（/uploads/xxx 或 /images/xxx）
        email         TEXT    NOT NULL DEFAULT '',
        phone         TEXT    NOT NULL DEFAULT '',
        avatar        TEXT    NOT NULL DEFAULT '',
        -- 店铺资料（卖家）：店铺简介、店铺 logo
        shop_intro    TEXT    NOT NULL DEFAULT '',
        shop_logo     TEXT    NOT NULL DEFAULT '',
        created_at    TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    -- 登录会话：登录成功签发一个随机 token，前端之后每次请求都带上
    CREATE TABLE IF NOT EXISTS sessions (
        token      TEXT PRIMARY KEY,
        username   TEXT NOT NULL,
        role       TEXT NOT NULL DEFAULT 'buyer',
        -- token 过期时间（默认签发后 24 小时）
        expires_at TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    -- 商品分类树：parent_id = 0 表示顶级分类，其余挂在某个顶级分类下
    CREATE TABLE IF NOT EXISTS categories (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        name       TEXT    NOT NULL,
        parent_id  INTEGER NOT NULL DEFAULT 0,
        icon       TEXT    NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    -- 商品：原先前端写死在 product.js，现在由卖家后台维护
    CREATE TABLE IF NOT EXISTS products (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        -- 所属卖家账号（每个卖家只能看到 / 管理自己的商品）
        seller       TEXT    NOT NULL DEFAULT 'seller',
        -- 所属分类（categories.id，优先挂到二级分类）
        category_id  INTEGER NOT NULL DEFAULT 0,
        name         TEXT    NOT NULL,
        brand        TEXT    NOT NULL DEFAULT '',
        cost         REAL    NOT NULL,
        color        TEXT    NOT NULL DEFAULT '白色',
        sales        INTEGER NOT NULL DEFAULT 0,
        stock        INTEGER NOT NULL DEFAULT 0,
        image        TEXT    NOT NULL DEFAULT '',
        image_detail TEXT    NOT NULL DEFAULT '',
        description  TEXT    NOT NULL DEFAULT '',
        -- 商品详情富文本（HTML，保存时会过滤脚本与危险标签）
        detail_html  TEXT    NOT NULL DEFAULT '',
        specs_json   TEXT    NOT NULL DEFAULT '[]',
        params_json  TEXT    NOT NULL DEFAULT '[]',
        -- 售后政策：seller_review 退货需商家同意 / seven_days 七天无理由退货（自动通过）
        return_policy TEXT   NOT NULL DEFAULT 'seller_review',
        -- 1 在售 / 0 已下架
        status       INTEGER NOT NULL DEFAULT 1,
        created_at   TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
        updated_at   TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    -- 商品多图（详情页轮播图），product_id 外键指向 products，删除商品时自动级联删除
    CREATE TABLE IF NOT EXISTS product_images (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        url        TEXT    NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_product_images_product ON product_images (product_id, sort_order, id);

    -- 操作日志：登录、下单、发货、退货等关键操作留痕
    CREATE TABLE IF NOT EXISTS operation_logs (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        username   TEXT    NOT NULL DEFAULT '',
        role       TEXT    NOT NULL DEFAULT '',
        action     TEXT    NOT NULL,
        target     TEXT    NOT NULL DEFAULT '',
        detail     TEXT    NOT NULL DEFAULT '',
        ip         TEXT    NOT NULL DEFAULT '',
        created_at TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
    CREATE INDEX IF NOT EXISTS idx_operation_logs_user ON operation_logs (username, id DESC);

    -- 优惠券：面额、门槛、每人可用次数；seller 为空表示平台通用券，否则为对应店铺专享券
    CREATE TABLE IF NOT EXISTS coupons (
        code           TEXT    PRIMARY KEY,
        amount         REAL    NOT NULL,
        min_amount     REAL    NOT NULL DEFAULT 0,
        per_user_limit INTEGER NOT NULL DEFAULT 1,
        enabled        INTEGER NOT NULL DEFAULT 1,
        remark         TEXT,
        seller         TEXT    NOT NULL DEFAULT '',
        valid_from     TEXT,
        valid_until    TEXT,
        -- 发放总量，-1 表示不限量
        total_stock    INTEGER NOT NULL DEFAULT -1
    );

    -- 买家收货地址簿
    CREATE TABLE IF NOT EXISTS addresses (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        username   TEXT    NOT NULL,
        recipient  TEXT    NOT NULL,
        phone      TEXT    NOT NULL,
        address    TEXT    NOT NULL,
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
    CREATE INDEX IF NOT EXISTS idx_addresses_user ON addresses (username, id DESC);

    -- 商品收藏
    CREATE TABLE IF NOT EXISTS favorites (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        username   TEXT    NOT NULL,
        product_id INTEGER NOT NULL,
        created_at TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
        UNIQUE (username, product_id)
    );

    -- 站点运营配置（轮播图、公告、限时特惠，值为 JSON 文本）
    CREATE TABLE IF NOT EXISTS site_config (
        key   TEXT PRIMARY KEY,
        value TEXT NOT NULL
    );

    -- 领券记录：领券中心领取的券，核销后 used 置 1
    CREATE TABLE IF NOT EXISTS coupon_claims (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        username   TEXT    NOT NULL,
        code       TEXT    NOT NULL,
        claimed_at TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
        used       INTEGER NOT NULL DEFAULT 0,
        used_at    TEXT,
        UNIQUE (username, code)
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
        -- 所属卖家账号（下单时按商品归属写入，卖家只能处理自己的订单）
        seller         TEXT    NOT NULL DEFAULT 'seller',
        address        TEXT    NOT NULL,
        recipient      TEXT    NOT NULL DEFAULT '',
        phone          TEXT    NOT NULL DEFAULT '',
        items_json     TEXT    NOT NULL,
        item_count     INTEGER NOT NULL,
        goods_amount   REAL    NOT NULL,
        discount       REAL    NOT NULL DEFAULT 0,
        coupon_code    TEXT,
        pay_amount     REAL    NOT NULL,
        -- 7 态订单状态机：
        -- pending_payment 待付款 / pending 待发货 / shipping 待收货（含运输中与已送达待确认）
        -- completed 已完成 / cancelled 已取消 / return_pending 退货中（退款/退货审核） / returned 已退货
        status         TEXT    NOT NULL DEFAULT 'pending_payment',
        created_at     TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
        -- 预计送达时间（卖家发货时写入 = 发货时间 + 2 分钟）
        deliver_at     TEXT    NOT NULL,
        shipped_at     TEXT,
        returned_at    TEXT,
        return_reason  TEXT,
        -- 卖家驳回退货时填写的原因
        return_reject_reason TEXT,
        -- 退货时优惠券是否返还：本项目活动券一律不返还，固定 0
        coupon_returned INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders (username, id DESC);

        -- 商品评价：订单送达后买家可对订单里的每件商品评价一次
    CREATE TABLE IF NOT EXISTS reviews (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id   INTEGER NOT NULL,
        product_id INTEGER NOT NULL,
        username   TEXT    NOT NULL,
        -- 1~5 星
        rating     INTEGER NOT NULL,
        content    TEXT    NOT NULL,
        -- 评价晒图（JSON 数组，存 /uploads/ 下的图片地址）
        images_json TEXT   NOT NULL DEFAULT '[]',
        created_at TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
        -- 同一订单里的同一件商品只能评价一次（唯一约束兜底）
        UNIQUE (order_id, product_id)
    );

    CREATE INDEX IF NOT EXISTS idx_reviews_product ON reviews (product_id, id DESC);

    -- 买家咨询 / 售后会话：购买前关联商品（product_id），购买后关联订单（order_id）
    CREATE TABLE IF NOT EXISTS conversations (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        buyer        TEXT    NOT NULL,
        seller       TEXT    NOT NULL,
        product_id   INTEGER,
        order_id     INTEGER,
        title        TEXT    NOT NULL DEFAULT '',
        created_at   TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
        updated_at   TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
        buyer_unread  INTEGER NOT NULL DEFAULT 0,
        seller_unread INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_conversations_buyer ON conversations (buyer, updated_at DESC, id DESC);
    CREATE INDEX IF NOT EXISTS idx_conversations_seller ON conversations (seller, updated_at DESC, id DESC);

    -- 会话消息：role 标记发送方身份（buyer / seller）
    CREATE TABLE IF NOT EXISTS messages (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        conversation_id INTEGER NOT NULL,
        sender          TEXT    NOT NULL,
        role            TEXT    NOT NULL,
        content         TEXT    NOT NULL,
        created_at      TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
    CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages (conversation_id, id ASC);
`);

// 老库补列：CREATE TABLE IF NOT EXISTS 不会给已存在的表加列
function ensureColumn(table, column, definition) {
    const columns = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
    if (!columns.includes(column)) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
        return true;
    }
    return false;
}
// 默认支持「七天无理由退货（自动通过）」的商品 id：生活好物与部分外设小件；
// 其余高价值耳机、键盘、手表、双肩包默认「退货需商家同意」，卖家可在商品管理里调整
const SEVEN_DAY_PRODUCT_IDS = [13, 14, 16, 19, 20, 22, 26, 29, 30, 31, 32, 33, 34];
ensureColumn('users', 'role', "TEXT NOT NULL DEFAULT 'buyer'");
ensureColumn('users', 'shop_name', "TEXT NOT NULL DEFAULT ''");
ensureColumn('products', 'seller', "TEXT NOT NULL DEFAULT 'seller'");
ensureColumn('orders', 'seller', "TEXT NOT NULL DEFAULT 'seller'");
ensureColumn('orders', 'recipient', "TEXT NOT NULL DEFAULT ''");
ensureColumn('orders', 'phone', "TEXT NOT NULL DEFAULT ''");
ensureColumn('orders', 'shipped_at', 'TEXT');
ensureColumn('orders', 'return_reject_reason', 'TEXT');
ensureColumn('orders', 'payment_method', "TEXT NOT NULL DEFAULT 'online'");
ensureColumn('orders', 'shipping_fee', 'REAL NOT NULL DEFAULT 0');
ensureColumn('orders', 'tracking_no', "TEXT NOT NULL DEFAULT ''");
ensureColumn('orders', 'carrier', "TEXT NOT NULL DEFAULT ''");
ensureColumn('orders', 'confirmed_at', 'TEXT');
ensureColumn('coupons', 'seller', "TEXT NOT NULL DEFAULT ''");
ensureColumn('coupons', 'valid_from', 'TEXT');
ensureColumn('coupons', 'valid_until', 'TEXT');
ensureColumn('coupons', 'total_stock', 'INTEGER NOT NULL DEFAULT -1');
ensureColumn('reviews', 'images_json', "TEXT NOT NULL DEFAULT '[]'");
ensureColumn('orders', 'return_auto', 'INTEGER NOT NULL DEFAULT 0');
// 申请退货/退款前的订单状态（pending / shipping / completed），用于驳回时恢复原状态与展示进度
ensureColumn('orders', 'return_from_status', "TEXT NOT NULL DEFAULT ''");
// 7 态订单状态机新增列：支付时间 / 取消时间与原因 / 自动送达时间（待收货阶段内标记包裹已到达）
ensureColumn('orders', 'paid_at', 'TEXT');
ensureColumn('orders', 'cancelled_at', 'TEXT');
ensureColumn('orders', 'cancel_reason', "TEXT NOT NULL DEFAULT ''");
ensureColumn('orders', 'arrived_at', 'TEXT');
const returnPolicyAdded = ensureColumn('products', 'return_policy', "TEXT NOT NULL DEFAULT 'seller_review'");
// 个人资料 / 店铺资料 / 分类 / 富文本详情 / token 过期时间
ensureColumn('users', 'email', "TEXT NOT NULL DEFAULT ''");
ensureColumn('users', 'phone', "TEXT NOT NULL DEFAULT ''");
ensureColumn('users', 'avatar', "TEXT NOT NULL DEFAULT ''");
ensureColumn('users', 'shop_intro', "TEXT NOT NULL DEFAULT ''");
ensureColumn('users', 'shop_logo', "TEXT NOT NULL DEFAULT ''");
const categoryAdded = ensureColumn('products', 'category_id', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('products', 'detail_html', "TEXT NOT NULL DEFAULT ''");
ensureColumn('sessions', 'expires_at', 'TEXT');
// 老会话补一个过期时间（从现在起 24 小时），避免升级后现有登录态立刻失效
db.prepare("UPDATE sessions SET expires_at = datetime('now', 'localtime', '+24 hours') WHERE expires_at IS NULL OR expires_at = ''").run();

// 7 态订单状态机：老数据迁移（幂等）
// 1) 老订单下单即视为已付款（货到付款除外）：补 paid_at，避免自动发货计时从 0 重新开始
db.prepare(
    `UPDATE orders SET paid_at = COALESCE(paid_at, created_at)
      WHERE (paid_at IS NULL OR paid_at = '')
        AND payment_method <> 'cod'
        AND status IN ('pending', 'shipping', 'delivered', 'completed', 'return_pending', 'returned')`
).run();
// 2) 老 delivered 且已确认收货 -> completed（已完成）
db.prepare(
    `UPDATE orders SET status = 'completed'
      WHERE status = 'delivered' AND confirmed_at IS NOT NULL AND confirmed_at <> ''`
).run();
// 3) 老 delivered 未确认收货 -> shipping（待收货）+ arrived_at（包裹已送达，等待确认）
db.prepare(
    `UPDATE orders SET status = 'shipping', arrived_at = COALESCE(NULLIF(arrived_at, ''), deliver_at, datetime('now', 'localtime'))
      WHERE status = 'delivered'`
).run();
// 4) 老售后单的「申请前状态」delivered -> shipping 并保留 arrived_at，驳回时能恢复为「待收货（已送达）」
db.prepare(
    `UPDATE orders SET return_from_status = 'shipping',
            arrived_at = COALESCE(NULLIF(arrived_at, ''), deliver_at, datetime('now', 'localtime'))
      WHERE return_from_status = 'delivered'`
).run();
// 5) 已完成订单补齐 arrived_at（没有则用预计送达时间），方便时间线与「签收后 7 天」展示
db.prepare(
    `UPDATE orders SET arrived_at = COALESCE(NULLIF(arrived_at, ''), deliver_at, datetime('now', 'localtime'))
      WHERE status = 'completed' AND (arrived_at IS NULL OR arrived_at = '')`
).run();

/* ------------------------------ 商品分类 ------------------------------ */
// 5 个顶级分类 + 14 个二级分类（固定 id，幂等写入）
const CATEGORY_SEEDS = [
    // 顶级分类
    { id: 1,  name: '影音娱乐', parentId: 0,  icon: '🎧', sort: 1 },
    { id: 2,  name: '电脑外设', parentId: 0,  icon: '⌨️', sort: 2 },
    { id: 3,  name: '生活家居', parentId: 0,  icon: '🏠', sort: 3 },
    { id: 4,  name: '健康个护', parentId: 0,  icon: '🪥', sort: 4 },
    { id: 5,  name: '桌面收纳', parentId: 0,  icon: '🧺', sort: 5 },
    // 二级分类：影音娱乐
    { id: 11, name: '真无线耳机', parentId: 1, icon: '🎵', sort: 11 },
    { id: 12, name: '头戴式耳机', parentId: 1, icon: '🎼', sort: 12 },
    { id: 13, name: '蓝牙音箱',   parentId: 1, icon: '🔊', sort: 13 },
    // 二级分类：电脑外设
    { id: 21, name: '机械键盘',   parentId: 2, icon: '⌨️', sort: 21 },
    { id: 22, name: '鼠标',       parentId: 2, icon: '🖱️', sort: 22 },
    { id: 23, name: '智能穿戴',   parentId: 2, icon: '⌚', sort: 23 },
    // 二级分类：生活家居
    { id: 31, name: '双肩背包',   parentId: 3, icon: '🎒', sort: 31 },
    { id: 32, name: '保温杯具',   parentId: 3, icon: '☕', sort: 32 },
    { id: 33, name: '护眼台灯',   parentId: 3, icon: '💡', sort: 33 },
    // 二级分类：健康个护
    { id: 41, name: '口腔护理',   parentId: 4, icon: '🦷', sort: 41 },
    { id: 42, name: '便携风扇',   parentId: 4, icon: '🌀', sort: 42 },
    { id: 43, name: '加湿器',     parentId: 4, icon: '💧', sort: 43 },
    // 二级分类：桌面收纳
    { id: 51, name: '收纳整理',   parentId: 5, icon: '🗃️', sort: 51 },
    { id: 52, name: '桌面配件',   parentId: 5, icon: '🧩', sort: 52 }
];
const insertCategory = db.prepare(
    `INSERT OR IGNORE INTO categories (id, name, parent_id, icon, sort_order) VALUES (?, ?, ?, ?, ?)`
);
for (const c of CATEGORY_SEEDS) {
    insertCategory.run(c.id, c.name, c.parentId, c.icon, c.sort);
}

// 种子商品 -> 二级分类 id（未列出的新商品按名称关键词兜底归类）
const PRODUCT_CATEGORY_MAP = {
    1: 11, 2: 11, 6: 11,
    3: 12, 7: 12, 9: 12, 10: 12,
    4: 13, 5: 13, 8: 13, 16: 13, 25: 13, 26: 13,
    11: 21, 12: 21, 21: 21,
    13: 22, 14: 22, 22: 22, 23: 22,
    15: 23, 24: 23,
    17: 31, 27: 31,
    19: 32, 29: 32,
    20: 33, 30: 33,
    31: 41, 32: 42, 33: 43,
    34: 51
};
function guessCategoryId(name){
    const n = String(name || '').toLowerCase();
    if (/耳机|airpods|beats|bose|sony/.test(n)) return /头戴|solo|ep|qc35|h4/.test(n) ? 12 : 11;
    if (/音箱|扬声器|pill|sonos|a1/.test(n)) return 13;
    if (/键盘|keyboard/.test(n)) return 21;
    if (/鼠标|mouse/.test(n)) return 22;
    if (/手表|手环|watch|band/.test(n)) return 23;
    if (/背包|双肩/.test(n)) return 31;
    if (/保温杯|水杯|杯/.test(n)) return 32;
    if (/台灯|灯/.test(n)) return 33;
    if (/牙刷/.test(n)) return 41;
    if (/风扇/.test(n)) return 42;
    if (/加湿/.test(n)) return 43;
    if (/收纳/.test(n)) return 51;
    return 52;
}

// HTML 富文本过滤：去掉脚本 / iframe / 事件属性 / javascript: 协议等危险内容
function sanitizeHtml(input){
    let html = String(input == null ? '' : input);
    if (html.length > 60000) html = html.slice(0, 60000);
    html = html.replace(/<\s*(script|style|iframe|object|embed|link|meta|form|input|button|textarea|select)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '');
    html = html.replace(/<\s*\/?\s*(script|style|iframe|object|embed|link|meta|form|input|button|textarea|select)[^>]*>/gi, '');
    // 去掉所有 on* 事件属性（如 onerror / onclick）与 javascript: 协议
    html = html.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    html = html.replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '');
    html = html.replace(/(href|src)\s*=\s*("|')\s*(javascript:|vbscript:|data:text\/html)[^"']*\2/gi, '$1="#"');
    html = html.replace(/style\s*=\s*("|')[\s\S]*?expression[\s\S]*?\1/gi, '');
    return html.trim();
}

// 没有富文本详情时的默认详情 HTML（卖点 / 细节图 / 温馨提示）
function buildDefaultDetailHtml(row){
    const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'
    }[c]));
    const parts = [];
    const specs = safeJson(row.specs_json, []);
    if (Array.isArray(specs) && specs.length) {
        parts.push('<h3>核心卖点</h3>');
        parts.push('<ul>' + specs.map(s => '<li>' + esc(s) + '</li>').join('') + '</ul>');
    }
    if (row.image_detail && row.image_detail !== row.image) {
        parts.push('<p><img src="' + esc(row.image_detail) + '" alt="' + esc(row.name) + ' 细节图"></p>');
    }
    parts.push('<blockquote>温馨提示：商品图片仅供参考，请以实物为准；售后政策以商品页标注为准，如有疑问可点击「咨询卖家」联系店铺。</blockquote>');
    return parts.join('\n');
}

// 商品轮播多图：种子商品从 images 目录补充相关图片（演示多图轮播）
const EXTRA_PRODUCT_IMAGES = {
    1: ['/images/airPods_detail.jpg'],
    2: ['/images/BeatsX_1.jpg', '/images/BeatsX_2.jpg', '/images/BeatsX_3.jpg', '/images/BeatsX_4.jpg', '/images/PowerBeatsX_detail.jpg'],
    5: ['/images/sonos_detail.jpg'],
    8: ['/images/bo_1.jpg', '/images/bo_1_detail.jpg'],
    9: ['/images/bose.jpg', '/images/bose_detail.jpg'],
    10: ['/images/bo_2.jpg', '/images/bo_2_detail.jpg']
};

// 初始优惠券（已存在则跳过，不会重复插入）
// 平台通用券 + 每家店铺一张专享券（满减门槛、有效期、限量发放）
const seedCoupons = [
    // 优惠码       面额   最低消费  每人限用  备注                       店铺(seller)  有效期(天)  发放量
    ['wlgc2401', 200, 1000, 1, '全场通用，满 1000 可用', '', 90, 2000],
    ['NEW100', 100, 500, 1, '满 500 可用', '', 90, 1000],
    ['yd30', 30, 300, 1, '声动影音馆专享，满 300 减 30', 'seller', 60, 500],
    ['jk25', 25, 200, 1, '极客外设馆专享，满 200 减 25', 'seller2', 60, 500],
    ['sh60', 60, 500, 1, '生活优选馆专享，满 500 减 60', 'seller3', 60, 500]
];
const insertCoupon = db.prepare(
    `INSERT OR IGNORE INTO coupons
        (code, amount, min_amount, per_user_limit, remark, seller, valid_until, total_stock)
     VALUES (?, ?, ?, ?, ?, ?, datetime('now', 'localtime', ?), ?)`
);
for (const c of seedCoupons) {
    insertCoupon.run(c[0], c[1], c[2], c[3], c[4], c[5], `+${c[6]} days`, c[7]);
}
// 老库里的优惠券没有有效期 / 发放量：补一次，保证领券中心能显示到期时间与剩余数量
db.prepare("UPDATE coupons SET valid_until = datetime('now', 'localtime', '+90 days') WHERE valid_until IS NULL").run();
db.prepare("UPDATE coupons SET total_stock = 2000 WHERE code = 'wlgc2401' AND total_stock = -1").run();
db.prepare("UPDATE coupons SET total_stock = 1000 WHERE code = 'NEW100' AND total_stock = -1").run();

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

// 演示卖家账号（密码统一 seller123，各自经营不同店铺；已存在则跳过）
const seedSellers = [
    {
        username: 'seller', shopName: '声动影音馆',
        intro: '专注耳机、音箱与影音配件，正品保障，全场满 99 包邮。',
        logo: '/images/airPods.jpg'
    },
    {
        username: 'seller2', shopName: '极客外设馆',
        intro: '键盘、鼠标与智能穿戴，桌面外设一站配齐。',
        logo: '/images/kb87.jpg'
    },
    {
        username: 'seller3', shopName: '生活优选馆',
        intro: '双肩包、保温杯与桌面小物，让日常过得更顺手。',
        logo: '/images/backpack.jpg'
    }
];
(function seedSeller() {
    for (const s of seedSellers) {
        const exists = db.prepare('SELECT id, shop_name, shop_intro, shop_logo FROM users WHERE username = ?').get(s.username);
        if (exists) {
            // 老数据没有店铺名时补上
            if (!exists.shop_name) {
                db.prepare('UPDATE users SET shop_name = ? WHERE username = ?').run(s.shopName, s.username);
            }
            // 演示店铺默认简介 / logo（为空时才补，不覆盖卖家之后自己改的内容）
            if (!exists.shop_intro || !String(exists.shop_intro).trim()) {
                db.prepare('UPDATE users SET shop_intro = ? WHERE username = ?').run(s.intro, s.username);
            }
            if (!exists.shop_logo || !String(exists.shop_logo).trim()) {
                db.prepare('UPDATE users SET shop_logo = ? WHERE username = ?').run(s.logo, s.username);
            }
            continue;
        }
        const salt = crypto.randomBytes(16).toString('hex');
        db.prepare(
            'INSERT INTO users (username, password_hash, salt, role, shop_name, shop_intro, shop_logo) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).run(s.username, hashPassword('seller123', salt), salt, 'seller', s.shopName, s.intro, s.logo);
    }
    // 历史上注册的卖家如果没填店铺名，用「账号名的小店」兜底
    db.prepare(
        "UPDATE users SET shop_name = username || '的小店' WHERE role = 'seller' AND shop_name = ''"
    ).run();
})();

// 初始商品：按 id 幂等写入（老库缺哪件补哪件，新库一次写全）
(function seedProductData() {
    const insert = db.prepare(
        `INSERT OR IGNORE INTO products
            (id, seller, name, brand, cost, color, sales, stock, image, image_detail,
             description, specs_json, params_json, return_policy, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    for (const p of seedProducts) {
        const policy = p.returnPolicy === 'seven_days' || p.returnPolicy === 'seller_review'
            ? p.returnPolicy
            : (SEVEN_DAY_PRODUCT_IDS.indexOf(Number(p.id)) > -1 ? 'seven_days' : 'seller_review');
        insert.run(
            p.id, p.seller || 'seller', p.name, p.brand, p.cost, p.color, p.sales, p.stock,
            p.image, p.imageDetail, p.desc,
            JSON.stringify(p.specs || []), JSON.stringify(p.params || []), policy
        );
    }
    // 老库第一次补 return_policy 列时，按默认规则给部分商品标注「七天无理由退货」
    // （只执行一次，避免覆盖卖家之后在商品管理里手动改过的设置）
    if (returnPolicyAdded) {
        const mark = db.prepare("UPDATE products SET return_policy = 'seven_days' WHERE id = ?");
        for (const id of SEVEN_DAY_PRODUCT_IDS) mark.run(id);
        db.prepare("UPDATE products SET return_policy = 'seller_review' WHERE return_policy IS NULL OR return_policy = '' OR return_policy NOT IN ('seven_days', 'seller_review')").run();
    }
})();

// 分类 / 多图 / 富文本详情的初始化与老数据补齐（幂等，只在缺失时写入）
(function seedProductExtras() {
    // 1) 商品分类：未分类（category_id = 0）的商品按映射表 / 关键词补齐
    const allProducts = db.prepare('SELECT id, name, category_id, image, image_detail, description, specs_json, params_json, detail_html FROM products').all();
    const setCat = db.prepare('UPDATE products SET category_id = ? WHERE id = ?');
    for (const p of allProducts) {
        if (categoryAdded || !Number(p.category_id)) {
            const cid = PRODUCT_CATEGORY_MAP[p.id] || guessCategoryId(p.name);
            setCat.run(cid, p.id);
        }
    }
    // 2) 详情富文本：空的补一份默认详情 HTML
    const setHtml = db.prepare("UPDATE products SET detail_html = ? WHERE id = ?");
    for (const p of allProducts) {
        if (!String(p.detail_html || '').trim()) {
            setHtml.run(sanitizeHtml(buildDefaultDetailHtml(p)), p.id);
        }
    }
    // 3) 商品多图：没有任何轮播图的商品补一份（主图 + 相关细节图 / 同系列图）
    const hasImages = db.prepare('SELECT COUNT(*) AS c FROM product_images WHERE product_id = ?');
    const insertImage = db.prepare('INSERT INTO product_images (product_id, url, sort_order) VALUES (?, ?, ?)');
    for (const p of allProducts) {
        if (Number(hasImages.get(p.id).c) > 0) continue;
        const urls = [];
        const push = (u) => {
            const url = String(u || '').trim();
            if (url && urls.indexOf(url) < 0) urls.push(url);
        };
        push(p.image);
        (EXTRA_PRODUCT_IMAGES[p.id] || []).forEach(push);
        if (p.image_detail && p.image_detail !== p.image) push(p.image_detail);
        urls.forEach((url, i) => insertImage.run(p.id, url, i));
    }
})();

/* ------------------------- 库存随机刷新（演示用） ------------------------- */
// 每隔一段时间把所有商品的库存重新设为一个随机整数，模拟「实时库存」。
// 买家端 / 卖家端会定时轮询商品接口，页面上的库存数字会跟着自动更新。
// 默认每 20 分钟（1200 秒）随机刷新一次库存，可用环境变量 STOCK_REFRESH_SECONDS 覆盖
const STOCK_REFRESH_SECONDS = Math.max(5, Number(process.env.STOCK_REFRESH_SECONDS) || 1200);
const STOCK_MIN = 8;
const STOCK_MAX = 120;
let stockUpdatedAt = 0;
let stockTimer = null;

function randomStock() {
    return Math.floor(Math.random() * (STOCK_MAX - STOCK_MIN + 1)) + STOCK_MIN;
}

function refreshStockRandomly() {
    try {
        const rows = db.prepare('SELECT id FROM products').all();
        const update = db.prepare(
            "UPDATE products SET stock = ?, updated_at = datetime('now', 'localtime') WHERE id = ?"
        );
        for (const row of rows) {
            update.run(randomStock(), row.id);
        }
        stockUpdatedAt = Date.now();
    } catch (e) {
        console.error('库存随机刷新失败:', e.message);
    }
}

// 接口附带同步给前端的库存刷新信息
function stockMeta() {
    return {
        stockUpdatedAt: stockUpdatedAt,
        stockRefreshSeconds: STOCK_REFRESH_SECONDS
    };
}

function startStockAutoRefresh() {
    refreshStockRandomly();
    if (stockTimer) clearInterval(stockTimer);
    stockTimer = setInterval(refreshStockRandomly, STOCK_REFRESH_SECONDS * 1000);
    if (stockTimer.unref) stockTimer.unref();
}

/* ------------------------- 站点运营配置 / 限时特惠 ------------------------- */

const FREE_SHIPPING_THRESHOLD = 99;
const SHIPPING_FEE = 10;

// 运费规则：商品总额满 99 元包邮，否则运费 10 元
function shippingFeeOf(goodsAmount){
    const amount = Number(goodsAmount) || 0;
    if (amount <= 0) return 0;
    return amount >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
}

function localNowStr(){
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} `
        + `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

const DEFAULT_BANNERS = [
    {
        tag: '声动影音馆 · 影音焕新',
        title: '耳机音箱 低至 ¥159',
        sub: 'AirPods、Bose 降噪耳机、桌面音箱，一站听个够',
        btn: '去影音馆',
        to: '/list?shop=声动影音馆',
        img: '/images/airPods.jpg',
        tone: 'blue'
    },
    {
        tag: '极客外设馆 · 桌面升级',
        title: '机械键盘 无线鼠标',
        sub: '68 键三模、人体工学垂直鼠标，手感一步到位',
        btn: '去外设馆',
        to: '/list?shop=极客外设馆',
        img: '/images/kb87.jpg',
        tone: 'indigo'
    },
    {
        tag: '生活优选馆 · 日常好物',
        title: '通勤背包与桌面小物',
        sub: '双肩包、保温杯、台灯、收纳盒，日子过得更顺手',
        btn: '去生活馆',
        to: '/list?shop=生活优选馆',
        img: '/images/backpack2.jpg',
        tone: 'amber'
    }
];
const DEFAULT_ANNOUNCEMENT = {
    enabled: true,
    text: '全场满 1000 减 200（码 wlgc2401）；三家店铺各有专享券，先领券再下单更划算。'
};
const EMPTY_FLASH = {
    enabled: false,
    title: '限时特惠',
    discountPercent: 0,
    endsAt: 0,
    productIds: []
};

function getConfig(key, fallback){
    try {
        const row = db.prepare('SELECT value FROM site_config WHERE key = ?').get(key);
        return row ? safeJson(row.value, fallback) : fallback;
    } catch (e) {
        return fallback;
    }
}

function setConfig(key, value){
    db.prepare(
        `INSERT INTO site_config (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run(key, JSON.stringify(value));
}

function normalizeBanners(raw){
    const tones = ['blue', 'indigo', 'amber'];
    if (!Array.isArray(raw) || !raw.length) {
        return DEFAULT_BANNERS.map(b => Object.assign({}, b));
    }
    return raw.slice(0, 5).map((b, i) => ({
        tag: String((b && b.tag) || '').slice(0, 30) || ('专题活动 ' + (i + 1)),
        title: String((b && b.title) || '').slice(0, 30) || '好物集市',
        sub: String((b && b.sub) || '').slice(0, 60),
        btn: String((b && b.btn) || '').slice(0, 12) || '去看看',
        to: String((b && b.to) || '').slice(0, 120) || '/list',
        img: String((b && b.img) || '').slice(0, 200) || '/images/airPods.jpg',
        tone: tones.indexOf(b && b.tone) > -1 ? b.tone : tones[i % tones.length]
    }));
}

// 运营配置（公开）：轮播、公告、限时特惠活动概要
function getSitePublic(){
    const banners = normalizeBanners(getConfig('banners', null));
    const annRaw = getConfig('announcement', null) || DEFAULT_ANNOUNCEMENT;
    const flash = getActiveFlash();
    return {
        banners: banners,
        announcement: {
            enabled: annRaw.enabled !== false,
            text: String(annRaw.text || '')
        },
        flash: {
            enabled: !!flash.enabled,
            title: flash.title || '限时特惠',
            discountPercent: flash.discountPercent || 0,
            endsAt: flash.endsAt || 0,
            productIds: flash.productIds || []
        }
    };
}

// 当前生效中的限时特惠；未启用 / 已过期 / 没选商品都视为未生效
function getActiveFlash(){
    const raw = getConfig('flash', null) || EMPTY_FLASH;
    const pct = Number(raw.discountPercent) || 0;
    const endsAt = Number(raw.endsAt) || 0;
    const ids = Array.isArray(raw.productIds) ? raw.productIds.map(Number).filter(Number.isFinite) : [];
    if (!raw.enabled || !(pct > 0 && pct < 100) || !(endsAt > Date.now()) || !ids.length) {
        return Object.assign({}, EMPTY_FLASH, {
            title: raw.title || '限时特惠',
            discountPercent: pct > 0 && pct < 100 ? pct : 0,
            endsAt: endsAt,
            productIds: ids
        });
    }
    return {
        enabled: true,
        title: String(raw.title || '限时特惠').slice(0, 20),
        discountPercent: pct,
        endsAt: endsAt,
        productIds: ids
    };
}

function calcPromoPrice(cost, pct){
    const sale = Math.round(Number(cost) * (100 - Number(pct))) / 100;
    return sale > 0 ? sale : Number(cost);
}

/* ------------------------------ 通用工具 ------------------------------ */

// 优惠券是否在有效期内
function couponExpired(coupon){
    const now = localNowStr();
    const from = coupon.valid_from ? String(coupon.valid_from).replace('T', ' ').slice(0, 19) : '';
    const until = coupon.valid_until ? String(coupon.valid_until).replace('T', ' ').slice(0, 19) : '';
    if (from && now < from) return true;
    if (until && now > until) return true;
    return false;
}

// 优惠券剩余可领数量（-1 表示不限量）
function couponRemaining(coupon){
    const total = coupon && coupon.total_stock != null ? Number(coupon.total_stock) : -1;
    if (total < 0) return -1;
    const claimed = db.prepare('SELECT COUNT(*) AS c FROM coupon_claims WHERE code = ?').get(coupon.code).c;
    return Math.max(0, total - claimed);
}

function shopNameOf(seller){
    if (!seller) return '';
    const row = db.prepare('SELECT shop_name FROM users WHERE username = ?').get(seller);
    return (row && row.shop_name) || seller;
}

function safeJson(text, fallback) {
    try {
        const value = JSON.parse(text);
        return value == null ? fallback : value;
    } catch (e) {
        return fallback;
    }
}

// 商品行 -> 接口输出（字段名与前端原来的 product.js 保持一致）
// 额外带上所属卖家 seller / 店铺名 shopName / 评价数与平均分
function formatProduct(row, opts) {
    const options = opts || {};
    // 买家端默认应用限时特惠价；卖家接口传 buyer:false 保留原价
    const buyer = options.buyer !== false;
    const count = Number(row.rating_count || 0);
    const avg = count > 0 ? Math.round(Number(row.rating_avg || 0) * 10) / 10 : 0;
    const flash = options.flash !== undefined ? options.flash : getActiveFlash();
    const baseCost = Number(row.cost);
    let cost = baseCost;
    let promo = null;
    if (flash && flash.enabled && flash.productIds.indexOf(Number(row.id)) > -1) {
        const sale = calcPromoPrice(baseCost, flash.discountPercent);
        if (sale > 0 && sale < baseCost) {
            promo = {
                title: flash.title || '限时特惠',
                discountPercent: flash.discountPercent,
                endsAt: flash.endsAt
            };
            if (buyer) cost = sale;
        }
    }
    const product = {
        id: row.id,
        seller: row.seller || 'seller',
        shopName: row.shop_name || (row.seller || 'seller'),
        shopLogo: row.shop_logo || '',
        shopIntro: row.shop_intro || '',
        categoryId: Number(row.category_id) || 0,
        categoryName: row.category_name || '',
        parentCategoryId: Number(row.parent_category_id) || 0,
        parentCategoryName: row.parent_category_name || '',
        name: row.name,
        brand: row.brand,
        // 买家端 cost 为当前成交价（特惠期内为特惠价），originalCost 恒为原价
        cost: cost,
        originalCost: baseCost,
        promo: promo,
        color: row.color,
        sales: row.sales,
        stock: row.stock,
        image: row.image,
        imageDetail: row.image_detail || row.image,
        // 多图轮播（product_images，主图排第一）
        images: productImagesOf(row),
        desc: row.description,
        // 富文本详情（HTML，已过滤危险标签）
        detailHtml: sanitizeHtml(row.detail_html || ''),
        specs: safeJson(row.specs_json, []),
        params: safeJson(row.params_json, []),
        // 售后政策：seven_days 七天无理由（自动通过极速退款）/ seller_review 需商家同意后退货
        returnPolicy: row.return_policy === 'seven_days' ? 'seven_days' : 'seller_review',
        returnPolicyText: row.return_policy === 'seven_days' ? '7 天无理由退货' : '退货需商家同意',
        status: row.status,
        ratingAvg: avg,
        ratingCount: count,
        createdAt: row.created_at,
        updatedAt: row.updated_at
    };
    if (!buyer && promo) {
        // 卖家端：单独给出特惠价，方便后台知道商品正在参加活动
        product.promoPrice = calcPromoPrice(baseCost, flash.discountPercent);
    }
    return product;
}

// 商品多图：优先读取 product_images 表，没有记录时退回主图 / 详情图
function productImagesOf(row){
    const rows = db.prepare(
        'SELECT url FROM product_images WHERE product_id = ? ORDER BY sort_order ASC, id ASC'
    ).all(row.id);
    const urls = [];
    const push = (u) => {
        const url = String(u || '').trim();
        if (url && urls.indexOf(url) < 0) urls.push(url);
    };
    if (row.image) push(row.image);
    rows.forEach(r => push(r.url));
    if (row.image_detail && row.image_detail !== row.image) push(row.image_detail);
    return urls;
}

// 商品查询统一带上店铺名、分类名和评价统计（子查询在数据量小的课堂项目里足够用）
const PRODUCT_SELECT = `
    SELECT p.*,
           u.shop_name AS shop_name,
           u.shop_logo AS shop_logo,
           u.shop_intro AS shop_intro,
           c.name AS category_name,
           c.parent_id AS parent_category_id,
           pc.name AS parent_category_name,
           (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id) AS rating_count,
           (SELECT AVG(r.rating) FROM reviews r WHERE r.product_id = p.id) AS rating_avg
      FROM products p
      LEFT JOIN users u ON u.username = p.seller
      LEFT JOIN categories c ON c.id = p.category_id
      LEFT JOIN categories pc ON pc.id = c.parent_id
`;

function normalizeSpecs(value) {
    if (Array.isArray(value)) {
        return value.map(s => String(s).trim()).filter(Boolean);
    }
    return String(value || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
}

// 规格参数支持两种写法：数组 [{k,v}]，或每行 "键:值" / "键：值"
function normalizeParams(value) {
    if (Array.isArray(value)) {
        return value
            .filter(p => p && (p.k || p.key))
            .map(p => ({
                k: String(p.k || p.key).trim(),
                v: String(p.v == null ? '' : p.v).trim()
            }));
    }
    const rows = [];
    String(value || '').split(/\r?\n/).forEach(line => {
        const text = line.trim();
        if (!text) return;
        const m = text.match(/^([^:：]+)[:：](.*)$/);
        if (m) rows.push({ k: m[1].trim(), v: m[2].trim() });
        else rows.push({ k: text, v: '' });
    });
    return rows;
}

/* ------------------------------ 登录鉴权 ------------------------------ */

// 登录成功后签发 token（随机字符串，存 sessions 表，带 24 小时过期时间）
function issueToken(user) {
    const token = crypto.randomBytes(24).toString('hex');
    db.prepare(
        `INSERT INTO sessions (token, username, role, expires_at)
         VALUES (?, ?, ?, datetime('now', 'localtime', ?))`
    ).run(token, user.username, user.role || 'buyer', `+${TOKEN_TTL_SECONDS} seconds`);
    return token;
}

// 清理已经过期的会话
function pruneExpiredSessions() {
    try {
        db.prepare("DELETE FROM sessions WHERE expires_at IS NOT NULL AND expires_at <> '' AND expires_at <= datetime('now', 'localtime')").run();
    } catch (e) { /* 忽略清理异常 */ }
}

// 操作日志：关键业务操作（登录 / 下单 / 发货 / 退货等）统一留痕
function logOperation(req, action, target, detail, actor) {
    try {
        const username = actor && actor.username
            ? actor.username
            : ((req.user && req.user.username) || (req.body && req.body.username) || '');
        const role = actor && actor.role
            ? actor.role
            : ((req.user && req.user.role) || '');
        db.prepare(
            `INSERT INTO operation_logs (username, role, action, target, detail, ip)
             VALUES (?, ?, ?, ?, ?, ?)`
        ).run(
            String(username || '').slice(0, 40),
            String(role || '').slice(0, 20),
            String(action || '').slice(0, 40),
            String(target == null ? '' : target).slice(0, 120),
            String(detail == null ? '' : detail).slice(0, 500),
            String((req && req.ip) || '').slice(0, 64)
        );
    } catch (e) {
        console.error('操作日志写入失败:', e.message);
    }
}

// 从请求头 X-Token 找到当前登录用户；查不到 / 已过期就 401
function auth(req, res, next) {
    const token = String(req.headers['x-token'] || '').trim();
    if (!token) {
        return res.status(401).json({ message: '请先登录' });
    }
    const session = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
    if (!session) {
        return res.status(401).json({ message: '登录已失效，请重新登录' });
    }
    if (session.expires_at) {
        const now = localNowStr();
        if (String(session.expires_at).slice(0, 19) <= now) {
            db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
            return res.status(401).json({
                message: '登录已过期（登录状态有效期为 24 小时），请重新登录',
                expired: true
            });
        }
    }
    const user = db.prepare('SELECT id, username, role, email, phone, avatar, shop_name FROM users WHERE username = ?')
        .get(session.username);
    if (!user) {
        return res.status(401).json({ message: '账号不存在，请重新登录' });
    }
    req.user = user;
    req.token = token;
    next();
}

// 角色校验：买家接口只有买家能调，卖家接口只有卖家能调
function allowRole(role) {
    return function (req, res, next) {
        if (!req.user || req.user.role !== role) {
            return res.status(403).json({ message: '当前账号无权进行该操作' });
        }
        next();
    };
}

/* ------------------------------- 接口层 ------------------------------- */

const app = express();

// 每个请求生成 requestId，方便排查问题
app.use('/api', (req, res, next) => {
    req.requestId = crypto.randomBytes(4).toString('hex');
    res.setHeader('X-Request-Id', req.requestId);
    next();
});

// 统一响应结构：{ code, message, data, requestId }
//   code = 0 表示成功；非 0 时与 HTTP 状态码一致（400 / 401 / 403 / 404 / 409 / 500 …）
//   这里通过包装 res.json 自动完成，业务路由仍可沿用原来的写法
app.use('/api', (req, res, next) => {
    const originalJson = res.json.bind(res);
    res.json = function (payload) {
        if (payload && payload.__raw === true) {
            delete payload.__raw;
            return originalJson(payload);
        }
        const status = res.statusCode || 200;
        const isError = status >= 400;
        let message = isError ? '请求失败' : '请求成功';
        let data = {};
        if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
            data = Object.assign({}, payload);
            if (typeof payload.message === 'string') message = payload.message;
        } else if (Array.isArray(payload)) {
            data = { list: payload };
        } else if (payload !== undefined && payload !== null) {
            data = { value: payload };
        }
        return originalJson({
            code: isError ? status : 0,
            message: message,
            data: data,
            requestId: req.requestId || ''
        });
    };
    next();
});

// 评价晒图以 base64 上传，放宽 JSON 体积限制（放在统一响应包装之后，解析失败也能返回统一结构）
app.use(express.json({ limit: '6mb' }));

// 注册（role 可选：buyer 买家 / seller 卖家，默认买家）
app.post('/api/register', (req, res) => {
    const username = String((req.body && req.body.username) || '').trim();
    const password = String((req.body && req.body.password) || '');
    const role = req.body && req.body.role === 'seller' ? 'seller' : 'buyer';

    if (!username || !password) {
        return res.status(400).json({ message: '账号或密码不能为空' });
    }
    if (username.length > 32 || password.length > 64) {
        return res.status(400).json({ message: '账号或密码长度超出限制' });
    }
    if (username.length < 2) {
        return res.status(400).json({ message: '账号至少 2 个字符' });
    }
    if (password.length < 6) {
        return res.status(400).json({ message: '密码至少 6 位' });
    }

    const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (exists) {
        return res.status(409).json({ message: '该账号已存在，请直接登录！' });
    }

    const salt = crypto.randomBytes(16).toString('hex');
    // 新注册的卖家默认送一个空白店铺，商品需要自己一件件添加
    const shopName = role === 'seller' ? username + '的小店' : '';
    try {
        db.prepare(
            'INSERT INTO users (username, password_hash, salt, role, shop_name) VALUES (?, ?, ?, ?, ?)'
        ).run(username, hashPassword(password, salt), salt, role, shopName);
    } catch (e) {
        // 并发下唯一索引冲突也走这里
        return res.status(409).json({ message: '该账号已存在，请直接登录！' });
    }
    logOperation(req, 'register', username, `注册${role === 'seller' ? '卖家' : '买家'}账号「${username}」`, { username: username, role: role });

    res.json({
        message: role === 'seller'
            ? '卖家账号注册成功，登录后可在卖家后台添加自己的商品！'
            : '注册成功，请前往登录！'
    });
});

// 登录：成功后返回 token 和角色；role 可选，传了会校验入口是否选对
app.post('/api/login', (req, res) => {
    const username = String((req.body && req.body.username) || '').trim();
    const password = String((req.body && req.body.password) || '');
    const wantRole = req.body && (req.body.role === 'seller' || req.body.role === 'buyer')
        ? req.body.role : '';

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

    const role = user.role || 'buyer';
    // 从「我是买家 / 我是商户」入口进入时，账号身份必须和入口一致
    if (wantRole && wantRole !== role) {
        return res.status(403).json({
            message: role === 'seller'
                ? '该账号是商户账号，请返回选择「我是商户」登录'
                : '该账号是买家账号，请返回选择「我是买家」登录',
            correctRole: role
        });
    }
    const shopName = role === 'seller' ? (user.shop_name || (user.username + '的小店')) : '';
    pruneExpiredSessions();
    const token = issueToken(user);
    const sessionRow = db.prepare('SELECT expires_at FROM sessions WHERE token = ?').get(token);
    logOperation(req, 'login', user.username, `${role === 'seller' ? '卖家' : '买家'}「${user.username}」登录成功`, { username: user.username, role: role });
    res.json({
        message: '登录成功',
        username: user.username,
        role: role,
        shopName: shopName,
        email: user.email || '',
        phone: user.phone || '',
        avatar: user.avatar || '',
        token: token,
        expiresIn: TOKEN_TTL_SECONDS,
        expiresAt: sessionRow ? sessionRow.expires_at : ''
    });
});

// 退出登录：删除本次会话 token
app.post('/api/logout', auth, (req, res) => {
    const token = String(req.headers['x-token'] || '').trim();
    logOperation(req, 'logout', req.user.username, '退出登录');
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    res.json({ message: '已退出登录' });
});

// 已注册账号数量（方便演示 / 自测）
app.get('/api/stats', (req, res) => {
    const row = db.prepare('SELECT COUNT(*) AS total FROM users').get();
    res.json({ total: row.total, products: db.prepare('SELECT COUNT(*) AS c FROM products').get().c });
});

/* --------------------------- 个人资料 / 账号安全 --------------------------- */

function formatMe(user){
    return {
        username: user.username,
        role: user.role || 'buyer',
        shopName: user.role === 'seller' ? (user.shop_name || (user.username + '的小店')) : '',
        shopIntro: user.shop_intro || '',
        shopLogo: user.shop_logo || '',
        email: user.email || '',
        phone: user.phone || '',
        avatar: user.avatar || '',
        createdAt: user.created_at || ''
    };
}

// 当前登录用户资料
app.get('/api/me', auth, (req, res) => {
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(req.user.username);
    if (!user) return res.status(404).json({ message: '账号不存在' });
    res.json({ user: formatMe(user), serverTime: localNowStr() });
});

// 修改个人资料：邮箱 / 手机号 / 头像
app.put('/api/me', auth, (req, res) => {
    const b = req.body || {};
    const current = db.prepare('SELECT * FROM users WHERE username = ?').get(req.user.username);
    if (!current) return res.status(404).json({ message: '账号不存在' });

    const pick = (key) => String(b[key] === undefined || b[key] === null ? (current[key] || '') : b[key]).trim();
    const email = pick('email');
    const phone = pick('phone');
    const avatar = pick('avatar');

    if (email && email.length > 80) return res.status(400).json({ message: '邮箱不能超过 80 个字符' });
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        return res.status(400).json({ message: '请填写正确的邮箱地址' });
    }
    if (phone && !/^1[3-9]\d{9}$/.test(phone)) {
        return res.status(400).json({ message: '请填写正确的 11 位手机号' });
    }
    if (avatar) {
        if (avatar.length > 300) return res.status(400).json({ message: '头像地址过长' });
        if (!/^(\/uploads\/[A-Za-z0-9._-]+|\/images\/[A-Za-z0-9._-]+|https?:\/\/[^\s"']+)$/.test(avatar)) {
            return res.status(400).json({ message: '头像需为已上传的图片地址' });
        }
    }

    db.prepare('UPDATE users SET email = ?, phone = ?, avatar = ? WHERE username = ?')
        .run(email, phone, avatar, req.user.username);
    logOperation(req, 'profile_update', req.user.username, `更新个人资料（邮箱=${email || '空'}，手机=${phone || '空'}）`);
    const fresh = db.prepare('SELECT * FROM users WHERE username = ?').get(req.user.username);
    res.json({ message: '个人资料已保存', user: formatMe(fresh) });
});

// 修改密码：校验原密码，更新盐与哈希，并让其他设备上的旧登录失效
app.post('/api/me/password', auth, (req, res) => {
    const b = req.body || {};
    const oldPassword = String(b.oldPassword || '');
    const newPassword = String(b.newPassword || '');
    if (!oldPassword || !newPassword) {
        return res.status(400).json({ message: '请填写原密码和新密码' });
    }
    if (newPassword.length < 6 || newPassword.length > 64) {
        return res.status(400).json({ message: '新密码长度需在 6~64 位之间' });
    }
    if (newPassword === oldPassword) {
        return res.status(400).json({ message: '新密码不能与原密码相同' });
    }
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(req.user.username);
    if (!user) return res.status(404).json({ message: '账号不存在' });
    if (!safeEqual(hashPassword(oldPassword, user.salt), user.password_hash)) {
        return res.status(400).json({ message: '原密码不正确' });
    }
    const salt = crypto.randomBytes(16).toString('hex');
    db.prepare('UPDATE users SET password_hash = ?, salt = ? WHERE username = ?')
        .run(hashPassword(newPassword, salt), salt, req.user.username);
    // 保留当前 token，其他设备上的登录全部失效
    const token = String(req.headers['x-token'] || '').trim();
    db.prepare('DELETE FROM sessions WHERE username = ? AND token <> ?').run(req.user.username, token);
    logOperation(req, 'password_change', req.user.username, '修改登录密码，其他设备登录已失效');
    res.json({ message: '密码修改成功，其他设备上的登录已失效' });
});

// 我的操作日志（买家 / 卖家都可查看自己的最近操作）
app.get('/api/logs', auth, (req, res) => {
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const rows = db.prepare(
        `SELECT id, username, role, action, target, detail, ip, created_at
           FROM operation_logs
          WHERE username = ?
          ORDER BY id DESC
          LIMIT ?`
    ).all(req.user.username, limit);
    res.json({
        logs: rows.map(r => ({
            id: r.id,
            username: r.username,
            role: r.role,
            action: r.action,
            actionText: ACTION_TEXT[r.action] || r.action,
            target: r.target,
            detail: r.detail,
            ip: r.ip,
            createdAt: r.created_at
        }))
    });
});
const ACTION_TEXT = {
    register: '注册账号',
    login: '登录',
    logout: '退出登录',
    profile_update: '修改个人资料',
    password_change: '修改密码',
    shop_update: '修改店铺资料',
    product_create: '新增商品',
    product_update: '修改商品',
    product_delete: '删除商品',
    product_status: '上下架商品',
    product_batch_price: '批量改价',
    site_update: '保存运营配置',
    coupon_create: '新增优惠券',
    coupon_delete: '删除优惠券',
    order_create: '下单',
    order_pay: '支付订单',
    order_cancel: '取消订单',
    order_confirm: '确认收货',
    order_ship: '发货',
    order_return: '申请退款/退货',
    return_approve: '同意退款/退货',
    return_reject: '驳回退款/退货',
    review_create: '发表评价'
};

/* ------------------------------- 商品 -------------------------------- */

// 分类树（公开）：顶级分类 + 二级分类，并统计每个分类下的在售商品数
app.get('/api/categories', (req, res) => {
    const cats = db.prepare('SELECT * FROM categories ORDER BY sort_order ASC, id ASC').all();
    const counts = db.prepare(
        'SELECT category_id, COUNT(*) AS c FROM products WHERE status = 1 GROUP BY category_id'
    ).all();
    const countMap = {};
    counts.forEach(r => { countMap[r.category_id] = Number(r.c) || 0; });
    const categories = cats.filter(c => !Number(c.parent_id)).map(top => {
        const children = cats.filter(c => Number(c.parent_id) === Number(top.id)).map(c => ({
            id: c.id,
            name: c.name,
            icon: c.icon || '',
            parentId: c.parent_id,
            productCount: countMap[c.id] || 0
        }));
        return {
            id: top.id,
            name: top.name,
            icon: top.icon || '',
            parentId: 0,
            productCount: children.reduce((sum, c) => sum + c.productCount, 0) + (countMap[top.id] || 0),
            children: children
        };
    });
    res.json({ categories: categories, total: cats.length });
});

// 买家端：在售商品列表（服务端搜索 + 分类/店铺/品牌/颜色/价格筛选 + 排序 + 分页）
// 参数：keyword、page（默认 1）、pageSize（默认 12，最大 100）、categoryId（顶级分类含其子分类）、
//       shop、brand、color、minPrice、maxPrice、sort（sales / price-asc / price-desc / newest）
app.get('/api/products', (req, res) => {
    const flash = getActiveFlash();
    const keyword = String(req.query.keyword || '').trim().slice(0, 50);
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const pageSizeInput = parseInt(req.query.pageSize, 10);
    const pageSize = Number.isFinite(pageSizeInput) && pageSizeInput > 0 ? Math.min(100, pageSizeInput) : 12;
    const categoryRaw = req.query.categoryId !== undefined ? req.query.categoryId : req.query.category;
    const categoryId = Number(categoryRaw);
    const shop = String(req.query.shop || '').trim();
    const brand = String(req.query.brand || '').trim();
    const color = String(req.query.color || '').trim();
    const minRaw = req.query.minPrice;
    const maxRaw = req.query.maxPrice;
    const minPrice = minRaw !== undefined && minRaw !== '' ? Number(minRaw) : null;
    const maxPrice = maxRaw !== undefined && maxRaw !== '' ? Number(maxRaw) : null;
    const sort = String(req.query.sort || '').trim();

    const where = ['p.status = 1'];
    const params = [];
    if (keyword) {
        const escaped = keyword.replace(/[\\%_]/g, m => '\\' + m);
        const like = '%' + escaped + '%';
        where.push("(p.name LIKE ? ESCAPE '\\' OR p.brand LIKE ? ESCAPE '\\' OR u.shop_name LIKE ? ESCAPE '\\' OR p.description LIKE ? ESCAPE '\\' OR c.name LIKE ? ESCAPE '\\')");
        params.push(like, like, like, like, like);
    }
    if (Number.isFinite(categoryId) && categoryId > 0) {
        const cat = db.prepare('SELECT * FROM categories WHERE id = ?').get(categoryId);
        if (!cat) {
            where.push('1 = 0');
        } else if (!Number(cat.parent_id)) {
            const childIds = db.prepare('SELECT id FROM categories WHERE parent_id = ?').all(categoryId).map(r => Number(r.id));
            const ids = [categoryId].concat(childIds);
            where.push(`p.category_id IN (${ids.map(() => '?').join(',')})`);
            params.push(...ids);
        } else {
            where.push('p.category_id = ?');
            params.push(categoryId);
        }
    }
    if (shop) {
        where.push('(u.shop_name = ? OR p.seller = ?)');
        params.push(shop, shop);
    }
    if (brand) {
        where.push('p.brand = ?');
        params.push(brand);
    }
    if (color) {
        where.push('p.color = ?');
        params.push(color);
    }
    if (minPrice !== null && Number.isFinite(minPrice) && minPrice >= 0) {
        where.push('p.cost >= ?');
        params.push(minPrice);
    }
    if (maxPrice !== null && Number.isFinite(maxPrice) && maxPrice >= 0) {
        where.push('p.cost <= ?');
        params.push(maxPrice);
    }

    const whereSql = 'WHERE ' + where.join(' AND ');
    let orderSql = 'ORDER BY p.id ASC';
    if (sort === 'sales' || sort === 'sales_desc') orderSql = 'ORDER BY p.sales DESC, p.id ASC';
    else if (sort === 'price-asc' || sort === 'cost-asc' || sort === 'price_asc') orderSql = 'ORDER BY p.cost ASC, p.id ASC';
    else if (sort === 'price-desc' || sort === 'cost-desc' || sort === 'price_desc') orderSql = 'ORDER BY p.cost DESC, p.id ASC';
    else if (sort === 'newest' || sort === 'new') orderSql = 'ORDER BY p.created_at DESC, p.id DESC';

    const countRow = db.prepare(
        `SELECT COUNT(*) AS total
           FROM products p
           LEFT JOIN users u ON u.username = p.seller
           LEFT JOIN categories c ON c.id = p.category_id
           ${whereSql}`
    ).get(...params);
    const total = Number(countRow.total) || 0;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * pageSize;
    const rows = db.prepare(
        `${PRODUCT_SELECT} ${whereSql} ${orderSql} LIMIT ? OFFSET ?`
    ).all(...params, pageSize, offset);

    res.json({
        products: rows.map(row => formatProduct(row, { flash })),
        total: total,
        page: safePage,
        pageSize: pageSize,
        totalPages: totalPages,
        keyword: keyword,
        sort: sort,
        ...stockMeta()
    });
});

// 全部在售商品（供前端购物车 / 对比 / 搜索建议等全量查找；不分页）
app.get('/api/products/all', (req, res) => {
    const flash = getActiveFlash();
    const rows = db.prepare(`${PRODUCT_SELECT} WHERE p.status = 1 ORDER BY p.id ASC`).all();
    res.json({ products: rows.map(row => formatProduct(row, { flash })), ...stockMeta() });
});

// 买家端：商品详情（已下架的当作不存在；含多图轮播与富文本详情）
app.get('/api/products/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
        return res.status(400).json({ message: '商品编号有误' });
    }
    const row = db.prepare(`${PRODUCT_SELECT} WHERE p.id = ? AND p.status = 1`).get(id);
    if (!row) {
        return res.status(404).json({ message: '商品不存在或已下架' });
    }
    res.json({ product: formatProduct(row), ...stockMeta() });
});

// 商品评价列表（公开：商品详情页展示用户评价，含晒图）
app.get('/api/products/:id/reviews', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
        return res.status(400).json({ message: '商品编号有误' });
    }
    const product = db.prepare('SELECT id FROM products WHERE id = ?').get(id);
    if (!product) {
        return res.status(404).json({ message: '商品不存在' });
    }
    const rows = db.prepare(
        `SELECT id, product_id, username, rating, content, images_json, created_at
           FROM reviews
          WHERE product_id = ?
          ORDER BY id DESC`
    ).all(id);
    const stat = db.prepare(
        'SELECT COUNT(*) AS count, COALESCE(AVG(rating), 0) AS average FROM reviews WHERE product_id = ?'
    ).get(id);
    res.json({
        reviews: rows.map(r => ({
            id: r.id,
            productId: r.product_id,
            username: r.username,
            rating: r.rating,
            content: r.content,
            images: safeJson(r.images_json, []),
            createdAt: r.created_at
        })),
        count: stat.count,
        average: stat.count > 0 ? Math.round(stat.average * 10) / 10 : 0
    });
});

/* --------------------------- 运营配置 / 地址簿 / 收藏 --------------------------- */

// 首页运营配置（公开）：轮播、公告、限时特惠
app.get('/api/site', (req, res) => {
    res.json(getSitePublic());
});

// 卖家保存运营配置（演示项目：任意卖家账号都可维护全站轮播与公告）
app.put('/api/site', auth, allowRole('seller'), (req, res) => {
    const body = req.body || {};
    const seller = req.user.username;

    if (body.banners !== undefined) {
        if (!Array.isArray(body.banners)) {
            return res.status(400).json({ message: '轮播图数据格式有误' });
        }
        setConfig('banners', normalizeBanners(body.banners));
    }

    if (body.announcement !== undefined) {
        const ann = body.announcement || {};
        const text = String(ann.text || '').trim();
        if (text.length > 120) {
            return res.status(400).json({ message: '公告不能超过 120 个字' });
        }
        setConfig('announcement', { enabled: ann.enabled !== false, text: text });
    }

    if (body.flash !== undefined) {
        const f = body.flash || {};
        const enabled = !!f.enabled;
        const title = String(f.title || '限时特惠').trim().slice(0, 20) || '限时特惠';
        const pct = Number(f.discountPercent);
        const minutes = Number(f.durationMinutes || 0);
        // 只允许把自己店铺的在售商品加入限时特惠
        const ownIds = db.prepare('SELECT id FROM products WHERE seller = ? AND status = 1')
            .all(seller).map(r => Number(r.id));
        const productIds = (Array.isArray(f.productIds) ? f.productIds : [])
            .map(Number)
            .filter(id => ownIds.indexOf(id) > -1)
            .slice(0, 6);
        if (enabled) {
            if (!(pct > 0 && pct < 100) || Math.floor(pct) !== pct) {
                return res.status(400).json({ message: '折扣力度请填写 1~99 的整数（表示立减百分比）' });
            }
            if (!(minutes >= 1 && minutes <= 10080)) {
                return res.status(400).json({ message: '活动时长请填写 1~10080 分钟' });
            }
            if (!productIds.length) {
                return res.status(400).json({ message: '请至少选择一件本店铺的在售商品参加限时特惠' });
            }
            const endsAt = Date.now() + Math.round(minutes) * 60000;
            setConfig('flash', { enabled: true, title: title, discountPercent: Math.round(pct), endsAt: endsAt, productIds: productIds });
        } else {
            setConfig('flash', { enabled: false, title: title, discountPercent: 0, endsAt: 0, productIds: productIds });
        }
    }

    logOperation(req, 'site_update', 'site', `更新运营配置（${['banners', 'announcement', 'flash'].filter(k => body[k] !== undefined).join('、') || '无变更'}）`);
    res.json(Object.assign({ message: '运营配置已保存' }, getSitePublic()));
});

// 店铺列表（公开）：店铺名、简介、logo 与在售商品数
app.get('/api/shops', (req, res) => {
    const rows = db.prepare(
        `SELECT u.username, u.shop_name, u.shop_intro, u.shop_logo,
                (SELECT COUNT(*) FROM products p WHERE p.seller = u.username AND p.status = 1) AS product_count
           FROM users u
          WHERE u.role = 'seller'
          ORDER BY u.id ASC`
    ).all();
    res.json({
        shops: rows.map(r => ({
            seller: r.username,
            name: r.shop_name || (r.username + '的小店'),
            intro: r.shop_intro || '',
            logo: r.shop_logo || '',
            productCount: Number(r.product_count) || 0
        }))
    });
});

// 卖家查看自己的店铺资料
app.get('/api/seller/shop', auth, allowRole('seller'), (req, res) => {
    const row = db.prepare(
        `SELECT username, shop_name, shop_intro, shop_logo, created_at,
                (SELECT COUNT(*) FROM products p WHERE p.seller = users.username) AS product_count
           FROM users WHERE username = ?`
    ).get(req.user.username);
    if (!row) return res.status(404).json({ message: '账号不存在' });
    res.json({
        shop: {
            seller: row.username,
            name: row.shop_name || (row.username + '的小店'),
            intro: row.shop_intro || '',
            logo: row.shop_logo || '',
            productCount: Number(row.product_count) || 0,
            createdAt: row.created_at || ''
        }
    });
});

// 卖家修改店铺资料：店铺名 / 简介 / logo
app.put('/api/seller/shop', auth, allowRole('seller'), (req, res) => {
    const b = req.body || {};
    const current = db.prepare('SELECT * FROM users WHERE username = ?').get(req.user.username);
    if (!current) return res.status(404).json({ message: '账号不存在' });
    const pick = (key) => String(b[key] === undefined || b[key] === null ? (current[key] || '') : b[key]).trim();

    const shopName = String(b.shopName !== undefined ? b.shopName : (b.shop_name !== undefined ? b.shop_name : (current.shop_name || ''))).trim();
    const shopIntro = String(b.shopIntro !== undefined ? b.shopIntro : (b.shop_intro !== undefined ? b.shop_intro : (current.shop_intro || ''))).trim();
    const shopLogo = String(b.shopLogo !== undefined ? b.shopLogo : (b.shop_logo !== undefined ? b.shop_logo : (current.shop_logo || ''))).trim();

    if (!shopName) return res.status(400).json({ message: '请填写店铺名称' });
    if (shopName.length > 30) return res.status(400).json({ message: '店铺名称不能超过 30 个字' });
    if (shopIntro.length > 200) return res.status(400).json({ message: '店铺简介不能超过 200 个字' });
    if (shopLogo) {
        if (shopLogo.length > 300) return res.status(400).json({ message: '店铺 logo 地址过长' });
        if (!/^(\/uploads\/[A-Za-z0-9._-]+|\/images\/[A-Za-z0-9._-]+|https?:\/\/[^\s"']+)$/.test(shopLogo)) {
            return res.status(400).json({ message: '店铺 logo 需为已上传的图片地址' });
        }
    }
    db.prepare('UPDATE users SET shop_name = ?, shop_intro = ?, shop_logo = ? WHERE username = ?')
        .run(shopName, shopIntro, shopLogo, req.user.username);
    logOperation(req, 'shop_update', shopName, `更新店铺资料（名称=${shopName}，简介${shopIntro ? '已填写' : '为空'}，logo${shopLogo ? '已设置' : '为空'}）`);
    res.json({
        message: '店铺资料已保存',
        shop: {
            seller: req.user.username,
            name: shopName,
            intro: shopIntro,
            logo: shopLogo
        }
    });
});

// 地址簿校验
function readAddressBody(body, current){
    const b = body || {};
    const pick = (key) => String(b[key] == null ? (current ? current[key] : '') : b[key]).trim();
    const recipient = pick('recipient');
    const phone = pick('phone');
    const address = pick('address');
    const isDefault = b.isDefault === undefined ? (current ? !!current.is_default : false) : !!b.isDefault;
    if (!recipient) return { error: '请填写收货人姓名' };
    if (recipient.length > 20) return { error: '收货人姓名不能超过 20 个字' };
    if (!/^1[3-9]\d{9}$/.test(phone)) return { error: '请填写正确的 11 位手机号' };
    if (!address) return { error: '请填写详细收货地址' };
    if (address.length > 120) return { error: '收货地址不能超过 120 个字' };
    return { data: { recipient, phone, address, isDefault } };
}

function formatAddress(row){
    return {
        id: row.id,
        recipient: row.recipient,
        phone: row.phone,
        address: row.address,
        isDefault: !!row.is_default
    };
}

// 我的地址簿
app.get('/api/addresses', auth, allowRole('buyer'), (req, res) => {
    const rows = db.prepare(
        'SELECT * FROM addresses WHERE username = ? ORDER BY is_default DESC, id DESC'
    ).all(req.user.username);
    res.json({ addresses: rows.map(formatAddress) });
});

app.post('/api/addresses', auth, allowRole('buyer'), (req, res) => {
    const username = req.user.username;
    const parsed = readAddressBody(req.body, null);
    if (parsed.error) return res.status(400).json({ message: parsed.error });
    const d = parsed.data;
    const count = db.prepare('SELECT COUNT(*) AS c FROM addresses WHERE username = ?').get(username).c;
    const makeDefault = d.isDefault || count === 0;
    if (makeDefault) {
        db.prepare('UPDATE addresses SET is_default = 0 WHERE username = ?').run(username);
    }
    const info = db.prepare(
        'INSERT INTO addresses (username, recipient, phone, address, is_default) VALUES (?, ?, ?, ?, ?)'
    ).run(username, d.recipient, d.phone, d.address, makeDefault ? 1 : 0);
    const row = db.prepare('SELECT * FROM addresses WHERE id = ?').get(Number(info.lastInsertRowid));
    res.json({ message: '地址已保存', address: formatAddress(row) });
});

app.put('/api/addresses/:id', auth, allowRole('buyer'), (req, res) => {
    const id = Number(req.params.id);
    const username = req.user.username;
    const current = db.prepare('SELECT * FROM addresses WHERE id = ? AND username = ?').get(id, username);
    if (!current) return res.status(404).json({ message: '地址不存在' });
    const parsed = readAddressBody(req.body, current);
    if (parsed.error) return res.status(400).json({ message: parsed.error });
    const d = parsed.data;
    if (d.isDefault) {
        db.prepare('UPDATE addresses SET is_default = 0 WHERE username = ?').run(username);
    }
    db.prepare(
        'UPDATE addresses SET recipient = ?, phone = ?, address = ?, is_default = ? WHERE id = ? AND username = ?'
    ).run(d.recipient, d.phone, d.address, d.isDefault ? 1 : 0, id, username);
    const row = db.prepare('SELECT * FROM addresses WHERE id = ?').get(id);
    res.json({ message: '地址已更新', address: formatAddress(row) });
});

app.patch('/api/addresses/:id/default', auth, allowRole('buyer'), (req, res) => {
    const id = Number(req.params.id);
    const username = req.user.username;
    const current = db.prepare('SELECT id FROM addresses WHERE id = ? AND username = ?').get(id, username);
    if (!current) return res.status(404).json({ message: '地址不存在' });
    db.prepare('UPDATE addresses SET is_default = 0 WHERE username = ?').run(username);
    db.prepare('UPDATE addresses SET is_default = 1 WHERE id = ? AND username = ?').run(id, username);
    res.json({ message: '已设为默认地址' });
});

app.delete('/api/addresses/:id', auth, allowRole('buyer'), (req, res) => {
    const id = Number(req.params.id);
    const username = req.user.username;
    const current = db.prepare('SELECT * FROM addresses WHERE id = ? AND username = ?').get(id, username);
    if (!current) return res.status(404).json({ message: '地址不存在' });
    db.prepare('DELETE FROM addresses WHERE id = ? AND username = ?').run(id, username);
    if (current.is_default) {
        const next = db.prepare('SELECT id FROM addresses WHERE username = ? ORDER BY id DESC LIMIT 1').get(username);
        if (next) db.prepare('UPDATE addresses SET is_default = 1 WHERE id = ?').run(next.id);
    }
    res.json({ message: '地址已删除' });
});

// 收藏列表（返回商品卡片所需信息，按收藏时间倒序）
app.get('/api/favorites', auth, allowRole('buyer'), (req, res) => {
    const flash = getActiveFlash();
    const favRows = db.prepare(
        'SELECT product_id FROM favorites WHERE username = ? ORDER BY id DESC'
    ).all(req.user.username);
    const ids = favRows.map(r => Number(r.product_id));
    if (!ids.length) return res.json({ products: [] });
    const rows = db.prepare(`${PRODUCT_SELECT} WHERE p.status = 1`).all();
    const dict = {};
    rows.forEach(row => { dict[row.id] = row; });
    const products = ids.filter(id => dict[id]).map(id => formatProduct(dict[id], { flash }));
    res.json({ products: products });
});

// 收藏 / 取消收藏（切换）
app.post('/api/favorites/:productId/toggle', auth, allowRole('buyer'), (req, res) => {
    const productId = Number(req.params.productId);
    if (!Number.isFinite(productId)) return res.status(400).json({ message: '商品编号有误' });
    const product = db.prepare('SELECT id FROM products WHERE id = ? AND status = 1').get(productId);
    if (!product) return res.status(404).json({ message: '商品不存在或已下架' });
    const username = req.user.username;
    const exists = db.prepare('SELECT id FROM favorites WHERE username = ? AND product_id = ?')
        .get(username, productId);
    if (exists) {
        db.prepare('DELETE FROM favorites WHERE id = ?').run(exists.id);
        return res.json({ favorited: false, message: '已取消收藏' });
    }
    db.prepare('INSERT INTO favorites (username, product_id) VALUES (?, ?)').run(username, productId);
    res.json({ favorited: true, message: '已收藏，可在「我的收藏」查看' });
});

// 评价晒图上传（base64 转存到 uploads 目录）
app.post('/api/uploads', auth, (req, res) => {
    const dataUrl = String((req.body && req.body.dataUrl) || '');
    const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
    if (!match) {
        return res.status(400).json({ message: '仅支持 JPG / PNG / WebP 图片' });
    }
    const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
    let buf;
    try {
        buf = Buffer.from(match[2].replace(/\s/g, ''), 'base64');
    } catch (e) {
        return res.status(400).json({ message: '图片数据有误' });
    }
    if (!buf.length) return res.status(400).json({ message: '图片数据为空' });
    if (buf.length > 2 * 1024 * 1024) {
        return res.status(413).json({ message: '图片过大，请压缩后再上传（单张最大 2MB）' });
    }
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    const name = 'r_' + Date.now() + '_' + crypto.randomBytes(4).toString('hex') + '.' + ext;
    fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
    res.json({ message: '图片已上传', url: '/uploads/' + name });
});

/* ------------------------------ 优惠券 ------------------------------ */

// 领券中心：列出启用中的优惠券（平台券 + 各店铺专享券），附带领取 / 使用状态、有效期、剩余数量
app.get('/api/coupons', auth, allowRole('buyer'), (req, res) => {
    const username = req.user.username;
    const hasSellerParam = Object.prototype.hasOwnProperty.call(req.query, 'seller');
    const cartSeller = String(req.query.seller || '').trim();
    const rows = db.prepare(
        `SELECT c.*,
                (SELECT COUNT(*) FROM coupon_claims cl WHERE cl.code = c.code) AS claimed_total,
                (SELECT COUNT(*) FROM coupon_claims cl2 WHERE cl2.code = c.code AND cl2.username = ?) AS claimed,
                (SELECT COUNT(*) FROM coupon_usages u WHERE u.code = c.code AND u.username = ?) AS used
           FROM coupons c
          WHERE c.enabled = 1
          ORDER BY c.amount DESC, c.min_amount ASC`
    ).all(username, username);

    res.json({
        coupons: rows.map(r => {
            const seller = r.seller || '';
            const totalStock = r.total_stock == null ? -1 : Number(r.total_stock);
            const remaining = totalStock < 0 ? -1 : Math.max(0, totalStock - Number(r.claimed_total || 0));
            return {
                code: r.code,
                amount: r.amount,
                minAmount: r.min_amount,
                perUserLimit: r.per_user_limit,
                remark: r.remark || '',
                seller: seller,
                shopName: seller ? shopNameOf(seller) : '',
                scope: seller ? 'shop' : 'platform',
                validFrom: r.valid_from || '',
                validUntil: r.valid_until || '',
                totalStock: totalStock,
                remaining: remaining,
                expired: couponExpired(r),
                // 购物车带店铺参数时，用于判断这张券能不能用于当前店铺的商品；未传 seller 时视为领券中心全量展示
                usable: !seller || !hasSellerParam || seller === cartSeller,
                claimed: !!r.claimed,
                used: !!r.used
            };
        })
    });
});

// 领取优惠券：每个账号每张券限领一张，检查有效期与发放总量
app.post('/api/coupons/:code/claim', auth, allowRole('buyer'), (req, res) => {
    const username = req.user.username;
    const code = String(req.params.code || '').trim();
    const coupon = db.prepare('SELECT * FROM coupons WHERE code = ? AND enabled = 1').get(code);
    if (!coupon) {
        return res.status(404).json({ message: '优惠券不存在或已失效' });
    }
    if (couponExpired(coupon)) {
        return res.status(409).json({ message: '该优惠券已过期' });
    }
    const used = db.prepare(
        'SELECT COUNT(*) AS c FROM coupon_usages WHERE username = ? AND code = ?'
    ).get(username, code).c;
    if (used >= coupon.per_user_limit) {
        return res.status(409).json({ message: '该优惠券您已使用过，每个账号限用一次' });
    }
    const claimed = db.prepare(
        'SELECT id FROM coupon_claims WHERE username = ? AND code = ?'
    ).get(username, code);
    if (claimed) {
        return res.status(409).json({ message: '该优惠券已领取，去购物车使用吧' });
    }
    if (couponRemaining(coupon) === 0) {
        return res.status(409).json({ message: '该优惠券已被领完，下次早点来' });
    }
    db.prepare('INSERT INTO coupon_claims (username, code) VALUES (?, ?)').run(username, code);
    res.json({
        message: '领取成功',
        code: coupon.code,
        amount: coupon.amount,
        minAmount: coupon.min_amount,
        seller: coupon.seller || '',
        shopName: coupon.seller ? shopNameOf(coupon.seller) : ''
    });
});

// 校验优惠券：是否有效、是否过期、是否本店铺可用、是否满足门槛、该账号是否已用过
app.post('/api/coupon/check', auth, (req, res) => {
    const username = req.user.username;
    const code = String((req.body && req.body.code) || '').trim();
    const total = Number((req.body && req.body.total) || 0);
    const cartSeller = String((req.body && req.body.seller) || '').trim();

    if (!code) {
        return res.status(400).json({ message: '请输入优惠码' });
    }

    const coupon = db.prepare('SELECT * FROM coupons WHERE code = ? AND enabled = 1').get(code);
    if (!coupon) {
        return res.status(400).json({ message: '优惠码不存在或已失效' });
    }
    if (couponExpired(coupon)) {
        return res.status(400).json({ message: '该优惠码已过期' });
    }
    if (coupon.seller && coupon.seller !== cartSeller) {
        return res.status(400).json({
            message: `该优惠券仅限「${shopNameOf(coupon.seller)}」的商品使用`
        });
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
        seller: coupon.seller || '',
        shopName: coupon.seller ? shopNameOf(coupon.seller) : '',
        remaining: coupon.per_user_limit - used
    });
});

// 查询当前账号的优惠券使用记录
app.get('/api/coupon/usages', auth, (req, res) => {
    const rows = db.prepare(
        'SELECT code, used_at FROM coupon_usages WHERE username = ? ORDER BY id DESC'
    ).all(req.user.username);
    res.json({ usages: rows });
});

/* -------------------------------- 订单 -------------------------------- */

// 把订单的「时间驱动」状态流转惰性落库（查询 / 操作前调用即可，不用跑定时任务，服务重启也不丢状态）：
// 1) 超时未发货：已付款（或货到付款）且处于 pending 满 AUTO_SHIP_DELAY_SECONDS 的，由系统自动发货，
//    进入 shipping 并重新计算送达时间；
// 2) 自动送达：shipping 到达 deliver_at 后写入 arrived_at（仍属于「待收货」，等买家确认收货后才变 completed）；
// 3) 超时未支付：pending_payment 超过 PAY_TIMEOUT_SECONDS 自动取消并回补库存与销量。
function settleAutoShipOrders() {
    db.prepare(
        `UPDATE orders
            SET status = 'shipping',
                carrier = ?,
                tracking_no = 'AUTO' || printf('%06d', id),
                shipped_at = datetime('now', 'localtime'),
                deliver_at = datetime('now', 'localtime', ?)
          WHERE status = 'pending'
            AND datetime('now', 'localtime') >= datetime(COALESCE(NULLIF(paid_at, ''), created_at), '+' || ? || ' seconds')`
    ).run(AUTO_SHIP_CARRIER, `+${DELIVER_DELAY_SECONDS} seconds`, AUTO_SHIP_DELAY_SECONDS);
}

function settleAutoArriveOrders() {
    db.prepare(
        `UPDATE orders
            SET arrived_at = deliver_at
          WHERE status = 'shipping'
            AND (arrived_at IS NULL OR arrived_at = '')
            AND datetime('now', 'localtime') >= deliver_at`
    ).run();
}

// 取消订单并回补库存 / 销量（买家取消、超时未支付自动取消共用）
// 仅允许 pending_payment（待付款）与 pending（待发货，尚未发货）取消；返回是否取消成功
function cancelOrderAndRestore(order, reason) {
    const items = safeJson(order.items_json, []);
    db.exec('BEGIN IMMEDIATE');
    try {
        const info = db.prepare(
            `UPDATE orders
                SET status = 'cancelled',
                    cancelled_at = datetime('now', 'localtime'),
                    cancel_reason = ?,
                    coupon_returned = 0,
                    return_auto = 0,
                    return_from_status = ''
              WHERE id = ? AND status IN ('pending_payment', 'pending')`
        ).run(reason, order.id);
        if (!info.changes) {
            try { db.exec('ROLLBACK'); } catch (e) { /* 忽略回滚异常 */ }
            return false;
        }
        const restore = db.prepare(
            `UPDATE products
                SET stock = stock + ?,
                    sales = MAX(0, sales - ?),
                    updated_at = datetime('now', 'localtime')
              WHERE id = ?`
        );
        for (const it of items) {
            restore.run(Number(it.count) || 0, Number(it.count) || 0, Number(it.id));
        }
        db.exec('COMMIT');
        return true;
    } catch (e) {
        try { db.exec('ROLLBACK'); } catch (e2) { /* 忽略回滚异常 */ }
        return false;
    }
}

function settleExpiredUnpaidOrders() {
    const expired = db.prepare(
        `SELECT * FROM orders
          WHERE status = 'pending_payment'
            AND datetime('now', 'localtime') >= datetime(created_at, '+' || ? || ' seconds')`
    ).all(PAY_TIMEOUT_SECONDS);
    for (const order of expired) {
        cancelOrderAndRestore(order, '超时未支付，系统自动取消');
    }
}

function settleOrderStates() {
    settleAutoShipOrders();
    settleAutoArriveOrders();
    settleExpiredUnpaidOrders();
}

/* ---------- 售后政策：七天无理由（自动通过） / 需商家同意 ---------- */

function productPolicyOf(raw) {
    return raw === 'seven_days' ? 'seven_days' : 'seller_review';
}

// 给订单明细逐件补上售后政策：优先用下单时快照，老订单按商品表当前政策兜底
function applyItemPolicies(items) {
    const list = Array.isArray(items) ? items : [];
    const ids = [];
    list.forEach(it => {
        const id = Number(it && it.id);
        if (Number.isFinite(id) && ids.indexOf(id) === -1) ids.push(id);
    });
    const map = {};
    if (ids.length) {
        try {
            db.prepare(
                `SELECT id, return_policy FROM products WHERE id IN (${ids.map(() => '?').join(',')})`
            ).all(...ids).forEach(r => { map[r.id] = productPolicyOf(r.return_policy); });
        } catch (e) { /* 商品已删除时按需商家同意兜底 */ }
    }
    return list.map(it => {
        const snap = it && (it.returnPolicy === 'seven_days' || it.returnPolicy === 'seller_review')
            ? it.returnPolicy : '';
        const policy = snap || map[Number(it && it.id)] || 'seller_review';
        return Object.assign({}, it, {
            returnPolicy: policy,
            returnPolicyText: policy === 'seven_days' ? '7 天无理由退货' : '退货需商家同意'
        });
    });
}

// 签收后 7 天内才可走「七天无理由」自动退款
function sevenDayWindowOpen(order) {
    const raw = order && order.deliver_at ? String(order.deliver_at) : '';
    if (!raw) return true;
    const t = new Date(raw.replace(' ', 'T')).getTime();
    if (!Number.isFinite(t)) return true;
    return Date.now() - t <= 7 * 24 * 3600 * 1000;
}

// 订单行 -> 接口输出（解析商品明细、补上剩余送达秒数、标记每件商品是否已评价）
function formatOrder(row) {
    let items = [];
    try {
        items = JSON.parse(row.items_json);
    } catch (e) {
        items = [];
    }
    items = applyItemPolicies(items);

    // 该订单已有的评价：按 product_id 映射，方便买家订单页显示「已评价 / 去评价」
    const reviewMap = {};
    db.prepare(
        'SELECT product_id, rating, content, images_json, created_at FROM reviews WHERE order_id = ?'
    ).all(row.id).forEach(r => {
        reviewMap[r.product_id] = {
            rating: r.rating,
            content: r.content,
            images: safeJson(r.images_json, []),
            createdAt: r.created_at
        };
    });
    items = items.map(it => {
        const review = reviewMap[it.id] || null;
        return Object.assign({}, it, { reviewed: !!review, review: review });
    });
    const allSevenDays = items.length > 0 && items.every(it => it.returnPolicy === 'seven_days');
    const returnPolicy = allSevenDays ? 'seven_days' : 'seller_review';

    const remain = row.remain_seconds == null ? 0 : Number(row.remain_seconds);
    const payRemain = row.pay_remain_seconds == null ? 0 : Number(row.pay_remain_seconds);
    const paymentMethod = row.payment_method === 'cod' ? 'cod' : 'online';
    // 支付状态：unpaid 待付款 / paid 已付款 / refunded 已退款 / cod 货到付款 / closed 未付款已关闭
    let paymentStatus = 'unpaid';
    if (row.status === 'returned') {
        paymentStatus = 'refunded';
    } else if (row.status === 'cancelled') {
        paymentStatus = (paymentMethod === 'online' && row.paid_at) ? 'refunded' : 'closed';
    } else if (paymentMethod === 'cod') {
        paymentStatus = 'cod';
    } else if (row.paid_at) {
        paymentStatus = 'paid';
    }
    const arrived = row.status === 'shipping' && !!row.arrived_at;

    return {
        id: row.id,
        orderNo: row.order_no,
        username: row.username,
        seller: row.seller || 'seller',
        shopName: row.shop_name || (row.seller || 'seller'),
        recipient: row.recipient || '',
        phone: row.phone || '',
        address: row.address,
        items: items,
        itemCount: row.item_count,
        goodsAmount: row.goods_amount,
        discount: row.discount,
        couponCode: row.coupon_code || '',
        shippingFee: Number(row.shipping_fee || 0),
        payAmount: row.pay_amount,
        paymentMethod: paymentMethod,
        paymentStatus: paymentStatus,
        paidAt: row.paid_at || '',
        trackingNo: row.tracking_no || '',
        carrier: row.carrier || '',
        // 是否由系统自动发货（卖家超时未发货）
        autoShipped: row.carrier === AUTO_SHIP_CARRIER,
        status: row.status,
        createdAt: row.created_at,
        deliverAt: row.deliver_at,
        shippedAt: row.shipped_at || '',
        // 自动送达时间：待收货阶段包裹已到达的标记（到达后买家才能确认收货）
        arrivedAt: row.arrived_at || '',
        arrived: arrived,
        confirmedAt: row.confirmed_at || '',
        cancelledAt: row.cancelled_at || '',
        cancelReason: row.cancel_reason || '',
        returnedAt: row.returned_at || '',
        returnReason: row.return_reason || '',
        returnRejectReason: row.return_reject_reason || '',
        couponReturned: !!row.coupon_returned,
        // 售后政策：整单商品都支持七天无理由时才可自动通过
        returnPolicy: returnPolicy,
        returnPolicyText: allSevenDays ? '七天无理由退货（极速退款）' : '退货需商家同意',
        returnAuto: !!row.return_auto,
        // 申请售后前的订单状态：pending 未发货 / shipping 待收货 / completed 已完成（老订单为空）
        returnFromStatus: row.return_from_status || '',
        sevenDayOpen: sevenDayWindowOpen(row),
        // 剩余送达秒数（只有待收货且包裹还在途中时才有意义）
        remainSeconds: (row.status === 'shipping' && !row.arrived_at) ? Math.max(0, remain) : 0,
        // 待付款订单的剩余支付秒数（超时自动取消）
        payRemainSeconds: row.status === 'pending_payment' ? Math.max(0, payRemain) : 0
    };
}

const ORDER_SELECT = `
    SELECT o.*,
           u.shop_name AS shop_name,
           CAST(strftime('%s', o.deliver_at) AS INTEGER)
             - CAST(strftime('%s', 'now', 'localtime') AS INTEGER) AS remain_seconds,
           CAST(strftime('%s', datetime(o.created_at, '+' || ${Number(PAY_TIMEOUT_SECONDS)} || ' seconds')) AS INTEGER)
             - CAST(strftime('%s', 'now', 'localtime') AS INTEGER) AS pay_remain_seconds
      FROM orders o
      LEFT JOIN users u ON u.username = o.seller
`;

// 生成订单号：SO + 年月日时分秒 + 4 位随机数
function createOrderNo() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`
        + `${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
    return 'SO' + stamp + String(Math.floor(Math.random() * 9000) + 1000);
}

// 各状态订单数量（按卖家统计，卖家之间互不影响）
function orderCounts(seller) {
    const counts = { pending_payment: 0, pending: 0, shipping: 0, completed: 0, cancelled: 0, return_pending: 0, returned: 0 };
    db.prepare('SELECT status, COUNT(*) AS c FROM orders WHERE seller = ? GROUP BY status')
        .all(seller)
        .forEach(r => { counts[r.status] = r.c; });
    return counts;
}

// 下单请求幂等缓存：同一账号带相同 requestId 重复提交时直接返回已创建的订单
const recentOrderRequests = new Map();
setInterval(() => {
    const now = Date.now();
    for (const [key, value] of recentOrderRequests) {
        if (now - value.at > 15 * 60 * 1000) recentOrderRequests.delete(key);
    }
}, 5 * 60 * 1000).unref();

// 金额保留两位小数
function round2(n){
    return Math.round(Number(n) * 100) / 100;
}

// 计算某件商品当前成交价（限时特惠期内用特惠价）
function itemPriceOf(productRow, flash){
    const base = Number(productRow.cost);
    if (flash && flash.enabled && flash.productIds.indexOf(Number(productRow.id)) > -1) {
        const sale = calcPromoPrice(base, flash.discountPercent);
        if (sale > 0 && sale < base) return sale;
    }
    return base;
}

// 结算预览（确认订单页 / 购物车金额明细）：校验库存、计算商品金额、优惠、运费与应付
app.post('/api/orders/preview', auth, allowRole('buyer'), (req, res) => {
    const body = req.body || {};
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const couponCode = String(body.couponCode || '').trim();
    if (!rawItems.length) {
        return res.status(400).json({ message: '购物车为空，无法结算' });
    }
    const flash = getActiveFlash();
    const items = [];
    let goodsAmount = 0;
    let itemCount = 0;
    let orderSeller = '';

    for (const it of rawItems) {
        const id = Number(it && it.id);
        const count = Number(it && it.count);
        if (!Number.isFinite(id) || !Number.isFinite(count) || count <= 0 || !Number.isInteger(count)) {
            return res.status(400).json({ message: '商品数据有误，请刷新页面重试' });
        }
        const p = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
        if (!p || p.status !== 1) {
            return res.status(400).json({ message: '商品不存在或已下架，请刷新页面重试' });
        }
        if (p.stock < count) {
            return res.status(400).json({ message: `「${p.name}」库存不足，仅剩 ${p.stock} 件` });
        }
        const itemSeller = p.seller || 'seller';
        if (!orderSeller) orderSeller = itemSeller;
        else if (itemSeller !== orderSeller) {
            return res.status(400).json({ message: '购物车中包含不同店铺的商品，请分开下单' });
        }
        const price = itemPriceOf(p, flash);
        items.push({
            id: p.id, name: p.name, image: p.image, shopName: shopNameOf(itemSeller),
            cost: price, originalCost: Number(p.cost), count: count, stock: p.stock
        });
        goodsAmount += price * count;
        itemCount += count;
    }
    goodsAmount = round2(goodsAmount);

    let discount = 0;
    let coupon = null;
    let couponMessage = '';
    if (couponCode) {
        const c = db.prepare('SELECT * FROM coupons WHERE code = ? AND enabled = 1').get(couponCode);
        if (!c) {
            couponMessage = '优惠码不存在或已失效';
        } else if (couponExpired(c)) {
            couponMessage = '该优惠码已过期';
        } else if (c.seller && c.seller !== orderSeller) {
            couponMessage = `该优惠券仅限「${shopNameOf(c.seller)}」的商品使用`;
        } else if (goodsAmount < c.min_amount) {
            couponMessage = `该优惠码需满 ¥${c.min_amount} 可用`;
        } else {
            const used = db.prepare(
                'SELECT COUNT(*) AS c FROM coupon_usages WHERE username = ? AND code = ?'
            ).get(req.user.username, c.code).c;
            if (used >= c.per_user_limit) {
                couponMessage = '该优惠码您已使用过，每个账号限用一次';
            } else {
                discount = Math.min(Number(c.amount), goodsAmount);
                coupon = { code: c.code, amount: Number(c.amount), minAmount: Number(c.min_amount) };
            }
        }
    }

    const shippingFee = shippingFeeOf(goodsAmount);
    const payAmount = round2(Math.max(0, goodsAmount - discount) + shippingFee);
    res.json({
        items: items,
        itemCount: itemCount,
        seller: orderSeller,
        shopName: orderSeller ? shopNameOf(orderSeller) : '',
        goodsAmount: goodsAmount,
        discount: discount,
        coupon: coupon,
        couponMessage: couponMessage,
        shippingFee: shippingFee,
        freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
        payAmount: payAmount
    });
});

// 下单（买家）：校验库存 → 扣库存 → 核销优惠券 → 写订单，全部放在同一个事务里
app.post('/api/orders', auth, allowRole('buyer'), (req, res) => {
    const body = req.body || {};
    const username = req.user.username;
    let recipient = String(body.recipient || '').trim();
    let phone = String(body.phone || '').trim();
    let address = String(body.address || '').trim();
    const addressId = Number(body.addressId);
    const couponCode = String(body.couponCode || '').trim();
    const paymentMethod = body.paymentMethod === undefined || body.paymentMethod === ''
        ? 'online' : String(body.paymentMethod);
    const requestId = String(body.requestId || '').trim().slice(0, 64);
    const rawItems = Array.isArray(body.items) ? body.items : [];

    // 支持从地址簿选择：传了 addressId 就以地址簿中的地址为准
    if (Number.isFinite(addressId) && addressId > 0) {
        const addr = db.prepare('SELECT * FROM addresses WHERE id = ? AND username = ?')
            .get(addressId, username);
        if (!addr) {
            return res.status(400).json({ message: '收货地址不存在，请重新选择' });
        }
        recipient = addr.recipient;
        phone = addr.phone;
        address = addr.address;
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
    if (paymentMethod !== 'online' && paymentMethod !== 'cod') {
        return res.status(400).json({ message: '请选择正确的支付方式' });
    }
    if (!rawItems.length) {
        return res.status(400).json({ message: '购物车为空，无法下单' });
    }

    // 防重复提交：同一 requestId 在 15 分钟内只创建一个订单
    const reqKey = requestId ? (username + ':' + requestId) : '';
    if (reqKey) {
        const cached = recentOrderRequests.get(reqKey);
        if (cached && Date.now() - cached.at < 15 * 60 * 1000) {
            const existed = db.prepare(`${ORDER_SELECT} WHERE o.order_no = ?`).get(cached.orderNo);
            if (existed) {
                return res.json({
                    message: '订单已提交，无需重复提交',
                    order: formatOrder(existed),
                    duplicate: true,
                    deliverDelaySeconds: DELIVER_DELAY_SECONDS
                });
            }
        }
    }

    const orderNo = createOrderNo();
    const flash = getActiveFlash();
    let orderRow = null;

    function rollbackAnd(status, message) {
        try { db.exec('ROLLBACK'); } catch (e) { /* 忽略回滚异常 */ }
        return res.status(status).json({ message: message });
    }

    db.exec('BEGIN IMMEDIATE');
    try {
        // 1. 逐个商品核对：是否存在且在售、库存是否足够；价格/名称/图片一律以数据库为准
        const items = [];
        let goodsAmount = 0;
        let itemCount = 0;
        // 一个订单只归属一个卖家（购物车里如果混了多家店铺的商品，要求分开下单）
        let orderSeller = '';

        for (const it of rawItems) {
            const id = Number(it && it.id);
            const count = Number(it && it.count);
            if (!Number.isFinite(id) || !Number.isFinite(count) || count <= 0 || !Number.isInteger(count)) {
                return rollbackAnd(400, '商品数据有误，请刷新页面重试');
            }
            const p = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
            if (!p || p.status !== 1) {
                return rollbackAnd(400, '商品不存在或已下架，请刷新页面重试');
            }
            if (p.stock < count) {
                return rollbackAnd(400, `「${p.name}」库存不足，仅剩 ${p.stock} 件`);
            }
            const itemSeller = p.seller || 'seller';
            if (!orderSeller) {
                orderSeller = itemSeller;
            } else if (itemSeller !== orderSeller) {
                return rollbackAnd(400, '购物车中包含不同店铺的商品，请分开下单');
            }
            const price = itemPriceOf(p, flash);
            items.push({
                id: p.id,
                name: p.name,
                image: p.image,
                cost: price,
                originalCost: Number(p.cost),
                count: count,
                // 下单时快照商品的售后政策（老订单没有该字段时按商品当前政策兜底）
                returnPolicy: p.return_policy === 'seven_days' ? 'seven_days' : 'seller_review'
            });
            goodsAmount += price * count;
            itemCount += count;
        }
        goodsAmount = round2(goodsAmount);

        // 2. 校验优惠券（不满足就整单失败，避免下了单又没优惠）
        let coupon = null;
        let discount = 0;

        if (couponCode) {
            coupon = db.prepare('SELECT * FROM coupons WHERE code = ? AND enabled = 1').get(couponCode);
            if (!coupon) {
                return rollbackAnd(404, '优惠码不存在或已失效');
            }
            if (couponExpired(coupon)) {
                return rollbackAnd(400, '该优惠码已过期');
            }
            if (coupon.seller && coupon.seller !== orderSeller) {
                return rollbackAnd(400, `该优惠券仅限「${shopNameOf(coupon.seller)}」的商品使用`);
            }
            if (goodsAmount < coupon.min_amount) {
                return rollbackAnd(400, `该优惠码需满 ¥${coupon.min_amount} 可用`);
            }
            discount = Math.min(Number(coupon.amount), goodsAmount);

            // 先核销券：靠 UNIQUE(username, code) 兜底，重复使用会抛错
            try {
                db.prepare('INSERT INTO coupon_usages (username, code) VALUES (?, ?)')
                    .run(username, couponCode);
            } catch (e) {
                return rollbackAnd(409, '该优惠码您已使用过，每个账号限用一次');
            }
            // 同步标记领取记录为已使用（直接输码未领过的，也补一条已使用记录）
            db.prepare(
                `INSERT INTO coupon_claims (username, code, used, used_at)
                 VALUES (?, ?, 1, datetime('now', 'localtime'))
                 ON CONFLICT(username, code) DO UPDATE SET used = 1, used_at = datetime('now', 'localtime')`
            ).run(username, couponCode);
        }

        const shippingFee = shippingFeeOf(goodsAmount);
        const payAmount = round2(Math.max(0, goodsAmount - discount) + shippingFee);

        // 3. 写订单：在线支付初始状态 pending_payment（待付款），货到付款无需在线支付直接 pending（待发货）
        const initialStatus = paymentMethod === 'cod' ? 'pending' : 'pending_payment';
        db.prepare(
            `INSERT INTO orders
                (order_no, username, seller, recipient, phone, address, items_json, item_count,
                 goods_amount, discount, coupon_code, shipping_fee, pay_amount, payment_method,
                 status, deliver_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime', ?))`
        ).run(
            orderNo,
            username,
            orderSeller,
            recipient,
            phone,
            address,
            JSON.stringify(items),
            itemCount,
            goodsAmount,
            discount,
            coupon ? couponCode : null,
            shippingFee,
            payAmount,
            paymentMethod,
            initialStatus,
            `+${DELIVER_DELAY_SECONDS} seconds`
        );

        // 4. 扣库存、加销量
        const deduct = db.prepare(
            'UPDATE products SET stock = stock - ?, sales = sales + ?, updated_at = datetime(\'now\', \'localtime\') WHERE id = ?'
        );
        for (const item of items) {
            deduct.run(item.count, item.count, item.id);
        }

        db.exec('COMMIT');
        orderRow = db.prepare(`${ORDER_SELECT} WHERE order_no = ?`).get(orderNo);
    } catch (e) {
        try { db.exec('ROLLBACK'); } catch (e2) { /* 忽略回滚异常 */ }
        return res.status(500).json({ message: '下单失败，请稍后重试' });
    }

    if (reqKey) recentOrderRequests.set(reqKey, { at: Date.now(), orderNo: orderNo });
    const needPay = orderRow.status === 'pending_payment';
    logOperation(req, 'order_create', orderNo, `下单成功，订单 ${orderNo}，应付 ¥${orderRow.pay_amount}，共 ${orderRow.item_count} 件（${needPay ? '待付款' : '货到付款 · 待发货'}）`);

    res.json({
        message: needPay ? '下单成功，请尽快完成支付（超时未支付将自动取消）' : '下单成功，等待商家发货',
        order: formatOrder(orderRow),
        needPay: needPay,
        payTimeoutSeconds: PAY_TIMEOUT_SECONDS,
        deliverDelaySeconds: DELIVER_DELAY_SECONDS,
        autoShipDelaySeconds: AUTO_SHIP_DELAY_SECONDS
    });
});

// 买家模拟支付：pending_payment -> pending（待发货），写入 paid_at
// 演示项目不接入真实支付渠道，这里模拟「支付成功」回调
app.post('/api/orders/:id/pay', auth, allowRole('buyer'), (req, res) => {
    const id = Number(req.params.id);
    const username = req.user.username;
    if (!Number.isFinite(id)) {
        return res.status(400).json({ message: '订单号有误' });
    }
    settleOrderStates();
    const order = db.prepare('SELECT * FROM orders WHERE id = ? AND username = ?').get(id, username);
    if (!order) {
        return res.status(404).json({ message: '订单不存在' });
    }
    if (order.status === 'pending_payment') {
        const info = db.prepare(
            `UPDATE orders
                SET status = 'pending',
                    paid_at = datetime('now', 'localtime')
              WHERE id = ? AND username = ? AND status = 'pending_payment'`
        ).run(id, username);
        if (!info.changes) {
            return res.status(409).json({ message: '订单状态已变化，请刷新后重试' });
        }
    } else if (order.status === 'cancelled') {
        return res.status(409).json({ message: '订单已取消，无法支付' });
    } else if (order.status === 'returned') {
        return res.status(409).json({ message: '订单已退货退款，无需支付' });
    } else if (order.payment_method === 'cod' && !order.paid_at) {
        return res.status(409).json({ message: '该订单为货到付款，签收时再付款即可' });
    } else if (order.paid_at) {
        return res.status(409).json({ message: '订单已支付，请勿重复支付' });
    } else {
        return res.status(409).json({ message: '当前订单状态不能支付' });
    }

    const fresh = db.prepare(`${ORDER_SELECT} WHERE o.id = ?`).get(id);
    logOperation(req, 'order_pay', order.order_no, `模拟支付成功，订单 ${order.order_no}，实付 ¥${order.pay_amount}（${order.payment_method === 'cod' ? '货到付款' : '在线支付'}）`);
    res.json({
        message: '支付成功，等待商家发货',
        order: formatOrder(fresh),
        deliverDelaySeconds: DELIVER_DELAY_SECONDS,
        autoShipDelaySeconds: AUTO_SHIP_DELAY_SECONDS
    });
});

// 买家取消订单：待付款 / 待发货（未发货）可取消，取消后回补库存与销量（活动优惠券不返还）
app.post('/api/orders/:id/cancel', auth, allowRole('buyer'), (req, res) => {
    const id = Number(req.params.id);
    const username = req.user.username;
    if (!Number.isFinite(id)) {
        return res.status(400).json({ message: '订单号有误' });
    }
    const reasonInput = String((req.body && req.body.reason) || '').trim().slice(0, 100);
    settleOrderStates();
    const order = db.prepare('SELECT * FROM orders WHERE id = ? AND username = ?').get(id, username);
    if (!order) {
        return res.status(404).json({ message: '订单不存在' });
    }
    if (order.status === 'cancelled') {
        return res.status(409).json({ message: '该订单已取消，请勿重复操作' });
    }
    if (order.status === 'returned') {
        return res.status(409).json({ message: '该订单已退货，无法取消' });
    }
    if (order.status === 'return_pending') {
        return res.status(409).json({ message: '退款/退货申请审核中，暂不能取消订单' });
    }
    if (order.status === 'shipping') {
        return res.status(409).json({ message: '订单已发货，无法取消；如不需要可申请退款/退货' });
    }
    if (order.status === 'completed') {
        return res.status(409).json({ message: '订单已完成，无法取消；如有问题可申请售后' });
    }
    if (order.status !== 'pending_payment' && order.status !== 'pending') {
        return res.status(400).json({ message: '当前订单状态不能取消' });
    }

    const wasPaid = order.payment_method !== 'cod' && !!order.paid_at && order.status === 'pending';
    const reason = reasonInput || '买家取消订单';
    if (!cancelOrderAndRestore(order, reason)) {
        return res.status(409).json({ message: '订单状态已变化，请刷新后重试' });
    }
    const fresh = db.prepare(`${ORDER_SELECT} WHERE o.id = ?`).get(id);
    const couponTip = order.coupon_code ? '；活动优惠券不返还' : '';
    const scene = order.status === 'pending_payment'
        ? '取消未付款订单'
        : (wasPaid ? `取消待发货订单，退款 ¥${order.pay_amount} 原路退回` : '取消货到付款订单');
    logOperation(req, 'order_cancel', order.order_no, `${scene}，订单 ${order.order_no}，库存与销量已回补${couponTip}`);
    res.json({
        message: wasPaid
            ? `订单已取消，¥${order.pay_amount} 将原路退回${couponTip}`
            : `订单已取消，库存已释放${couponTip}`,
        order: formatOrder(fresh)
    });
});

// 买家确认收货：待收货且包裹已送达（arrived_at 已写入）-> completed（已完成）
app.post('/api/orders/:id/confirm', auth, allowRole('buyer'), (req, res) => {
    const id = Number(req.params.id);
    const username = req.user.username;
    if (!Number.isFinite(id)) {
        return res.status(400).json({ message: '订单号有误' });
    }
    settleOrderStates();
    const order = db.prepare('SELECT * FROM orders WHERE id = ? AND username = ?').get(id, username);
    if (!order) {
        return res.status(404).json({ message: '订单不存在' });
    }
    if (order.status === 'completed') {
        const freshDone = db.prepare(`${ORDER_SELECT} WHERE o.id = ?`).get(id);
        return res.json({ message: '该订单已确认收货', order: formatOrder(freshDone) });
    }
    if (order.status === 'return_pending' || order.status === 'returned') {
        return res.status(409).json({ message: '退货中的订单无需确认收货' });
    }
    if (order.status === 'cancelled') {
        return res.status(409).json({ message: '订单已取消，无需确认收货' });
    }
    if (order.status === 'pending_payment') {
        return res.status(409).json({ message: '订单尚未付款，请先完成支付' });
    }
    if (order.status === 'pending') {
        return res.status(409).json({ message: '商家尚未发货，暂不能确认收货' });
    }
    if (order.status !== 'shipping') {
        return res.status(409).json({ message: '当前订单状态不能确认收货' });
    }
    if (!order.arrived_at) {
        return res.status(409).json({ message: '包裹还在运输途中，送达后才能确认收货' });
    }
    db.prepare(
        `UPDATE orders
            SET status = 'completed',
                confirmed_at = datetime('now', 'localtime')
          WHERE id = ? AND username = ? AND status = 'shipping'`
    ).run(id, username);
    const fresh = db.prepare(`${ORDER_SELECT} WHERE o.id = ?`).get(id);
    logOperation(req, 'order_confirm', order.order_no, `确认收货，订单 ${order.order_no} 已完成`);
    res.json({
        message: '已确认收货，订单已完成，快去评价商品吧',
        order: formatOrder(fresh)
    });
});

// 买家订单列表：只返回当前登录账号自己的订单
app.get('/api/orders', auth, allowRole('buyer'), (req, res) => {
    settleOrderStates();
    const rows = db.prepare(`${ORDER_SELECT} WHERE o.username = ? ORDER BY o.id DESC`)
        .all(req.user.username);
    const orders = rows.map(formatOrder);
    res.json({
        orders: orders,
        // 已送达但还没点确认收货的订单数（待收货且包裹已到达）
        pendingConfirmCount: orders.filter(o => o.status === 'shipping' && o.arrived && !o.confirmedAt).length,
        // 待付款订单数（个人中心 / 订单页提醒）
        pendingPayCount: orders.filter(o => o.status === 'pending_payment').length,
        payTimeoutSeconds: PAY_TIMEOUT_SECONDS,
        deliverDelaySeconds: DELIVER_DELAY_SECONDS,
        autoShipDelaySeconds: AUTO_SHIP_DELAY_SECONDS
    });
});

// 买家申请退货 / 退款（未发货、运输中、已送达都可申请）：
// 1) 整单商品都是「七天无理由退货」且未签收（待发货 / 运输中）或签收未超过 7 天 → 自动通过并极速退款（回补库存）
// 2) 其他情况（含需商家同意的商品 / 已超过 7 天 / 混合订单）→ 进入「退货申请中」等待卖家审核
app.post('/api/orders/:id/return', auth, allowRole('buyer'), (req, res) => {
    const id = Number(req.params.id);
    const username = req.user.username;
    const reason = String((req.body && req.body.reason) || '').trim();

    if (!Number.isFinite(id)) {
        return res.status(400).json({ message: '订单号有误' });
    }
    if (!reason) {
        return res.status(400).json({ message: '请填写退货原因' });
    }

    settleOrderStates();

    const order = db.prepare('SELECT * FROM orders WHERE id = ? AND username = ?').get(id, username);
    if (!order) {
        return res.status(404).json({ message: '订单不存在' });
    }
    if (order.status === 'returned') {
        return res.status(409).json({ message: '该订单已退货退款，请勿重复操作' });
    }
    if (order.status === 'return_pending') {
        return res.status(409).json({ message: '退款申请已提交，请等待商家审核' });
    }
    if (order.status === 'pending_payment') {
        return res.status(400).json({ message: '订单尚未付款，无需申请退款，可直接取消订单' });
    }
    if (order.status === 'cancelled') {
        return res.status(400).json({ message: '订单已取消，不能申请退货' });
    }
    if (order.status !== 'pending' && order.status !== 'shipping' && order.status !== 'completed') {
        return res.status(400).json({ message: '当前订单状态不能申请退货' });
    }

    const fromStatus = order.status;
    // 是否已签收（包裹已送达）：completed 已完成，或处于待收货且 arrived_at 已写入
    const arrived = fromStatus === 'completed' || (fromStatus === 'shipping' && !!order.arrived_at);
    // 未发货 / 运输途中（尚未签收）不受「签收后 7 天」限制
    const preDelivery = !arrived;
    const rawItems = safeJson(order.items_json, []);
    const infoItems = applyItemPolicies(rawItems);
    const allSevenDays = infoItems.length > 0 && infoItems.every(it => it.returnPolicy === 'seven_days');
    const autoApprove = allSevenDays && (preDelivery || sevenDayWindowOpen(order));

    if (autoApprove) {
        db.exec('BEGIN IMMEDIATE');
        try {
            db.prepare(
                `UPDATE orders
                    SET status = 'returned',
                        return_reason = ?,
                        return_reject_reason = NULL,
                        returned_at = datetime('now', 'localtime'),
                        coupon_returned = 0,
                        return_auto = 1,
                        return_from_status = ?
                  WHERE id = ? AND username = ?`
            ).run(reason, fromStatus, id, username);
            const restore = db.prepare(
                `UPDATE products
                    SET stock = stock + ?,
                        sales = MAX(0, sales - ?),
                        updated_at = datetime('now', 'localtime')
                  WHERE id = ?`
            );
            for (const it of rawItems) {
                restore.run(Number(it.count) || 0, Number(it.count) || 0, Number(it.id));
            }
            db.exec('COMMIT');
        } catch (e) {
            try { db.exec('ROLLBACK'); } catch (e2) { /* 忽略回滚异常 */ }
            return res.status(500).json({ message: '退货处理失败，请稍后重试' });
        }
        const freshAuto = db.prepare(`${ORDER_SELECT} WHERE o.id = ?`).get(id);
        const couponTip = order.coupon_code ? '（活动优惠券不返还）' : '';
        logOperation(req, 'order_return', order.order_no, `申请七天无理由退货，系统自动通过并退款 ¥${order.pay_amount}（申请时状态：${fromStatus}）`);
        const scene = fromStatus === 'pending'
            ? '商家尚未发货，'
            : (fromStatus === 'shipping' ? '商品运输途中（无需签收），' : '');
        return res.json({
            message: preDelivery
                ? `${scene}七天无理由已极速退款，¥${order.pay_amount} 已按原支付方式退回${couponTip}`
                : `七天无理由退货已自动通过，¥${order.pay_amount} 已按原支付方式退回${couponTip}`,
            autoApproved: true,
            order: formatOrder(freshAuto)
        });
    }

    db.prepare(
        `UPDATE orders
            SET status = 'return_pending',
                return_reason = ?,
                return_reject_reason = NULL,
                returned_at = NULL,
                return_auto = 0,
                return_from_status = ?
          WHERE id = ? AND username = ?`
    ).run(reason, fromStatus, id, username);

    const fresh = db.prepare(`${ORDER_SELECT} WHERE o.id = ?`).get(id);

    let pendingMsg = '退货申请已提交，等待商家审核';
    if (fromStatus === 'pending') pendingMsg = '商家尚未发货，退款申请已提交，等待商家同意';
    else if (fromStatus === 'shipping' && preDelivery) pendingMsg = '商品运输中，退款申请已提交，等待商家同意';
    else if (allSevenDays && !sevenDayWindowOpen(order)) pendingMsg = '已超过签收后 7 天，退货申请已提交，等待商家审核';
    logOperation(req, 'order_return', order.order_no, `申请退款/退货，原因：${reason}（申请时状态：${fromStatus}），等待商家审核`);

    res.json({
        message: pendingMsg,
        autoApproved: false,
        order: formatOrder(fresh)
    });
});

// 单个订单详情（买家只能看自己的）
app.get('/api/orders/:id', auth, allowRole('buyer'), (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
        return res.status(400).json({ message: '订单号有误' });
    }
    settleOrderStates();
    const row = db.prepare(`${ORDER_SELECT} WHERE o.id = ? AND o.username = ?`)
        .get(id, req.user.username);
    if (!row) {
        return res.status(404).json({ message: '订单不存在' });
    }
    res.json({ order: formatOrder(row) });
});

// 买家评价商品：订单送达后可对订单中的商品逐件评价，同一订单同一商品只能评价一次
app.post('/api/orders/:id/reviews', auth, allowRole('buyer'), (req, res) => {
    const id = Number(req.params.id);
    const username = req.user.username;
    const body = req.body || {};
    const productId = Number(body.productId);
    const rating = Number(body.rating);
    const content = String(body.content || '').trim();

    if (!Number.isFinite(id) || !Number.isFinite(productId)) {
        return res.status(400).json({ message: '订单或商品参数有误' });
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return res.status(400).json({ message: '请选择 1~5 星评分' });
    }
    if (content.length < 2) {
        return res.status(400).json({ message: '请填写至少 2 个字的评价内容' });
    }
    if (content.length > 300) {
        return res.status(400).json({ message: '评价内容不能超过 300 个字' });
    }

    // 评价晒图：最多 3 张，只接受通过上传接口保存到 /uploads/ 的图片
    const rawImages = Array.isArray(body.images) ? body.images : [];
    const images = [];
    for (const img of rawImages) {
        const url = String(img || '').trim();
        if (!/^\/uploads\/[A-Za-z0-9_.-]+$/.test(url)) continue;
        if (images.indexOf(url) > -1) continue;
        if (!fs.existsSync(path.join(UPLOAD_DIR, url.replace('/uploads/', '')))) continue;
        images.push(url);
        if (images.length >= 3) break;
    }

    settleOrderStates();

    const order = db.prepare('SELECT * FROM orders WHERE id = ? AND username = ?').get(id, username);
    if (!order) {
        return res.status(404).json({ message: '订单不存在' });
    }
    if (order.status === 'returned') {
        return res.status(409).json({ message: '已退货的订单不能评价' });
    }
    if (order.status === 'cancelled') {
        return res.status(409).json({ message: '已取消的订单不能评价' });
    }
    if (order.status === 'pending_payment') {
        return res.status(409).json({ message: '订单尚未付款，不能评价' });
    }
    const arrivedForReview = order.status === 'completed' || (order.status === 'shipping' && !!order.arrived_at);
    if (!arrivedForReview) {
        return res.status(409).json({ message: '订单送达后才能评价商品' });
    }
    const items = safeJson(order.items_json, []);
    if (!items.some(it => Number(it.id) === productId)) {
        return res.status(400).json({ message: '该订单中没有这件商品' });
    }
    const product = db.prepare('SELECT id, name FROM products WHERE id = ?').get(productId);
    if (!product) {
        return res.status(404).json({ message: '商品不存在或已被删除' });
    }

    try {
        db.prepare(
            `INSERT INTO reviews (order_id, product_id, username, rating, content, images_json)
             VALUES (?, ?, ?, ?, ?, ?)`
        ).run(id, productId, username, rating, content, JSON.stringify(images));
    } catch (e) {
        return res.status(409).json({ message: '这件商品你已经评价过了' });
    }

    const row = db.prepare(
        'SELECT id, product_id, username, rating, content, images_json, created_at FROM reviews WHERE order_id = ? AND product_id = ?'
    ).get(id, productId);
    logOperation(req, 'review_create', `订单#${id} 商品#${productId}`, `评价商品#${productId}，${rating} 星：${content.slice(0, 60)}`);
    res.json({
        message: '评价成功，感谢你的反馈',
        review: {
            id: row.id,
            productId: row.product_id,
            username: row.username,
            rating: row.rating,
            content: row.content,
            images: safeJson(row.images_json, []),
            createdAt: row.created_at
        }
    });
});

/* ------------------------------ 卖家后台 ------------------------------ */

// 卖家商品列表：只返回当前卖家自己的商品（含已下架），价格保持原价并附特惠价提示
app.get('/api/seller/products', auth, allowRole('seller'), (req, res) => {
    const rows = db.prepare(
        `${PRODUCT_SELECT} WHERE p.seller = ? ORDER BY p.id DESC`
    ).all(req.user.username);
    res.json({ products: rows.map(row => formatProduct(row, { buyer: false })), ...stockMeta() });
});

// 可选商品图片（src/images 目录下的图片文件）
app.get('/api/seller/images', auth, allowRole('seller'), (req, res) => {
    let files = [];
    try {
        files = fs.readdirSync(IMAGE_DIR)
            .filter(name => /\.(jpe?g|png|gif|webp)$/i.test(name))
            .sort();
    } catch (e) {
        files = [];
    }
    res.json({ images: files.map(name => ({ name: name, url: '/images/' + name })) });
});

// 把请求体整理成商品字段，并做基础校验（分类 / 多图 / 富文本详情）
function readProductBody(body, current) {
    const b = body || {};
    const name = String(b.name == null ? '' : b.name).trim();
    const brand = String(b.brand == null ? '' : b.brand).trim();
    const cost = Number(b.cost);
    const stock = Number(b.stock);
    const color = String(b.color == null ? '' : b.color).trim() || '白色';
    const image = String(b.image == null ? '' : b.image).trim();
    const imageDetail = String(b.imageDetail == null ? '' : b.imageDetail).trim() || image;
    const desc = String(b.desc == null ? '' : b.desc).trim();
    const specs = normalizeSpecs(b.specs);
    const params = normalizeParams(b.params);
    const status = b.status === undefined
        ? (current ? current.status : 1)
        : (Number(b.status) ? 1 : 0);

    let returnPolicy = current && current.return_policy === 'seven_days' ? 'seven_days' : 'seller_review';
    if (b.returnPolicy !== undefined && b.returnPolicy !== null && b.returnPolicy !== '') {
        if (b.returnPolicy !== 'seven_days' && b.returnPolicy !== 'seller_review') {
            return { error: '售后政策只能选择「七天无理由退货」或「退货需商家同意」' };
        }
        returnPolicy = b.returnPolicy;
    }

    // 分类：必须是 categories 表里存在的分类；新增商品必须选择分类
    let categoryId = current ? (Number(current.category_id) || 0) : 0;
    if (b.categoryId !== undefined && b.categoryId !== null && b.categoryId !== '') {
        const cid = Number(b.categoryId);
        if (!Number.isFinite(cid) || cid <= 0) {
            return { error: '请选择有效的商品分类' };
        }
        const cat = db.prepare('SELECT id FROM categories WHERE id = ?').get(cid);
        if (!cat) return { error: '所选商品分类不存在' };
        categoryId = cid;
    }
    if (!categoryId) {
        return { error: '请选择商品分类' };
    }

    // 多图轮播：默认沿用旧图；允许传数组 images（最多 8 张）
    let images = null;
    if (b.images !== undefined) {
        let rawList = b.images;
        if (typeof rawList === 'string') {
            rawList = rawList.split(/\r?\n/);
        }
        if (!Array.isArray(rawList)) {
            return { error: '商品图片列表格式有误' };
        }
        images = [];
        for (const item of rawList) {
            const url = String(item == null ? '' : item).trim();
            if (!url) continue;
            if (url.length > 300 || !/^(\/uploads\/[A-Za-z0-9._-]+|\/images\/[A-Za-z0-9._-]+|https?:\/\/[^\s"']+)$/.test(url)) {
                return { error: '图片地址格式有误，仅支持商品图库或已上传的图片' };
            }
            if (images.indexOf(url) < 0) images.push(url);
        }
        if (images.length > 8) return { error: '轮播图最多 8 张' };
    }

    // 富文本详情：未传时新建商品自动生成默认详情，修改商品保持原详情
    let detailHtml = current ? String(current.detail_html || '') : '';
    if (b.detailHtml !== undefined && b.detailHtml !== null) {
        const rawHtml = String(b.detailHtml);
        if (rawHtml.length > 60000) return { error: '商品详情内容过长（最多 60000 字符）' };
        detailHtml = sanitizeHtml(rawHtml);
    } else if (!detailHtml) {
        detailHtml = sanitizeHtml(buildDefaultDetailHtml({
            name: name,
            image: image,
            image_detail: imageDetail,
            description: desc,
            specs_json: JSON.stringify(specs),
            params_json: JSON.stringify(params)
        }));
    }

    if (!name) return { error: '请填写商品名称' };
    if (name.length > 80) return { error: '商品名称不能超过 80 个字' };
    if (!Number.isFinite(cost) || cost < 0) return { error: '请填写正确的价格' };
    if (!Number.isFinite(stock) || stock < 0 || !Number.isInteger(stock)) {
        return { error: '库存必须是不小于 0 的整数' };
    }
    if (!image) return { error: '请选择商品图片' };

    return {
        data: {
            name: name,
            brand: brand,
            categoryId: categoryId,
            cost: Math.round(cost * 100) / 100,
            stock: stock,
            color: color,
            image: image,
            imageDetail: imageDetail,
            images: images,
            desc: desc,
            detailHtml: detailHtml,
            specs: specs,
            params: params,
            returnPolicy: returnPolicy,
            status: status
        }
    };
}

// 覆盖写入商品多图（主图固定排第一）
function replaceProductImages(productId, primaryImage, imageDetail, images) {
    const list = [];
    const push = (u) => {
        const url = String(u || '').trim();
        if (url && list.indexOf(url) < 0) list.push(url);
    };
    push(primaryImage);
    if (Array.isArray(images)) images.forEach(push);
    if (list.length === 1 && imageDetail && imageDetail !== primaryImage) push(imageDetail);
    db.prepare('DELETE FROM product_images WHERE product_id = ?').run(productId);
    const ins = db.prepare('INSERT INTO product_images (product_id, url, sort_order) VALUES (?, ?, ?)');
    list.slice(0, 8).forEach((url, i) => ins.run(productId, url, i));
    return list.slice(0, 8);
}

// 新增商品：自动归属到当前登录卖家名下（新注册的空白卖家也通过这里添加自己的商品）
app.post('/api/seller/products', auth, allowRole('seller'), (req, res) => {
    const parsed = readProductBody(req.body, null);
    if (parsed.error) {
        return res.status(400).json({ message: parsed.error });
    }
    const d = parsed.data;
    const info = db.prepare(
        `INSERT INTO products
            (seller, category_id, name, brand, cost, color, sales, stock, image, image_detail,
             description, detail_html, specs_json, params_json, return_policy, status)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        req.user.username, d.categoryId,
        d.name, d.brand, d.cost, d.color, d.stock, d.image, d.imageDetail,
        d.desc, d.detailHtml, JSON.stringify(d.specs), JSON.stringify(d.params), d.returnPolicy, d.status
    );
    const newId = Number(info.lastInsertRowid);
    replaceProductImages(newId, d.image, d.imageDetail, d.images);
    const row = db.prepare(`${PRODUCT_SELECT} WHERE p.id = ?`).get(newId);
    logOperation(req, 'product_create', `商品#${newId} ${d.name}`, `新增商品「${d.name}」，售价 ¥${d.cost}，库存 ${d.stock}，分类#${d.categoryId}`);
    res.json({ message: '商品已添加', product: formatProduct(row, { buyer: false }) });
});

// 修改商品
app.put('/api/seller/products/:id', auth, allowRole('seller'), (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
        return res.status(400).json({ message: '商品编号有误' });
    }
    const current = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!current) {
        return res.status(404).json({ message: '商品不存在' });
    }
    if ((current.seller || 'seller') !== req.user.username) {
        return res.status(403).json({ message: '不能修改其他店铺的商品' });
    }
    const parsed = readProductBody(req.body, current);
    if (parsed.error) {
        return res.status(400).json({ message: parsed.error });
    }
    const d = parsed.data;
    db.prepare(
        `UPDATE products
            SET name = ?, brand = ?, category_id = ?, cost = ?, color = ?, stock = ?,
                image = ?, image_detail = ?, description = ?, detail_html = ?,
                specs_json = ?, params_json = ?, return_policy = ?, status = ?,
                updated_at = datetime('now', 'localtime')
          WHERE id = ? AND seller = ?`
    ).run(
        d.name, d.brand, d.categoryId, d.cost, d.color, d.stock, d.image, d.imageDetail, d.desc, d.detailHtml,
        JSON.stringify(d.specs), JSON.stringify(d.params), d.returnPolicy, d.status, id, req.user.username
    );
    if (d.images !== null) {
        replaceProductImages(id, d.image, d.imageDetail, d.images);
    }
    const row = db.prepare(`${PRODUCT_SELECT} WHERE p.id = ?`).get(id);
    logOperation(req, 'product_update', `商品#${id} ${d.name}`, `修改商品「${d.name}」，售价 ¥${d.cost}，库存 ${d.stock}，分类#${d.categoryId}`);
    res.json({ message: '商品已更新', product: formatProduct(row, { buyer: false }) });
});

// 上架 / 下架
app.patch('/api/seller/products/:id/status', auth, allowRole('seller'), (req, res) => {
    const id = Number(req.params.id);
    const status = req.body && Number(req.body.status) ? 1 : 0;
    const current = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!current) {
        return res.status(404).json({ message: '商品不存在' });
    }
    if ((current.seller || 'seller') !== req.user.username) {
        return res.status(403).json({ message: '不能操作其他店铺的商品' });
    }
    db.prepare(
        "UPDATE products SET status = ?, updated_at = datetime('now', 'localtime') WHERE id = ? AND seller = ?"
    ).run(status, id, req.user.username);
    const row = db.prepare(`${PRODUCT_SELECT} WHERE p.id = ?`).get(id);
    logOperation(req, 'product_status', `商品#${id} ${current.name}`, status ? '上架商品' : '下架商品');
    res.json({
        message: status ? '商品已上架' : '商品已下架',
        product: formatProduct(row, { buyer: false })
    });
});

// 批量改价：按百分比调整 / 固定加减金额 / 统一设为指定价格（只改当前卖家自己的商品）
app.post('/api/seller/products/batch-price', auth, allowRole('seller'), (req, res) => {
    const seller = req.user.username;
    const body = req.body || {};
    const ids = Array.isArray(body.ids)
        ? [...new Set(body.ids.map(Number).filter(Number.isFinite))]
        : [];
    const mode = String(body.mode || '');
    const value = Number(body.value);

    if (!ids.length) {
        return res.status(400).json({ message: '请先勾选要改价的商品' });
    }
    if (ids.length > 100) {
        return res.status(400).json({ message: '一次最多修改 100 件商品' });
    }
    if (['percent', 'delta', 'set'].indexOf(mode) === -1) {
        return res.status(400).json({ message: '请选择正确的改价方式' });
    }
    if (!Number.isFinite(value)) {
        return res.status(400).json({ message: '请填写正确的改价数值' });
    }
    if (mode === 'percent' && (value === 0 || value <= -100 || value > 1000)) {
        return res.status(400).json({ message: '调价百分比需在 -99 ~ 1000 之间，且不能为 0' });
    }
    if (mode === 'set' && value <= 0) {
        return res.status(400).json({ message: '统一价格必须大于 0' });
    }

    const ownRows = db.prepare('SELECT id, cost FROM products WHERE seller = ?').all(seller);
    const ownMap = {};
    ownRows.forEach(r => { ownMap[Number(r.id)] = Number(r.cost); });
    const targets = ids.filter(id => ownMap[id] !== undefined);
    if (!targets.length) {
        return res.status(403).json({ message: '所选商品不属于当前店铺，无法改价' });
    }

    const update = db.prepare(
        "UPDATE products SET cost = ?, updated_at = datetime('now', 'localtime') WHERE id = ? AND seller = ?"
    );
    let updated = 0;
    db.exec('BEGIN IMMEDIATE');
    try {
        for (const id of targets) {
            const oldPrice = ownMap[id];
            let nextPrice;
            if (mode === 'percent') nextPrice = oldPrice * (1 + value / 100);
            else if (mode === 'delta') nextPrice = oldPrice + value;
            else nextPrice = value;
            nextPrice = Math.round(nextPrice * 100) / 100;
            if (!(nextPrice >= 0.01)) nextPrice = 0.01;
            if (nextPrice > 999999) {
                db.exec('ROLLBACK');
                return res.status(400).json({ message: '改价后价格超出上限，请调小数值' });
            }
            update.run(nextPrice, id, seller);
            updated++;
        }
        db.exec('COMMIT');
    } catch (e) {
        try { db.exec('ROLLBACK'); } catch (e2) { /* 忽略回滚异常 */ }
        return res.status(500).json({ message: '批量改价失败，请稍后重试' });
    }
    const rows = db.prepare(`${PRODUCT_SELECT} WHERE p.seller = ? ORDER BY p.id DESC`).all(seller);
    logOperation(req, 'product_batch_price', `${updated} 件商品`, `批量改价（方式：${mode}，数值：${value}）`);
    res.json({
        message: `已更新 ${updated} 件商品的价格`,
        updated: updated,
        products: rows.map(row => formatProduct(row, { buyer: false }))
    });
});

// 删除商品：有未完成订单（待发货/运输中/退货申请中）时不允许删除，避免订单对不上
function productInActiveOrders(productId) {
    const rows = db.prepare(
        "SELECT items_json FROM orders WHERE status IN ('pending_payment', 'pending', 'shipping', 'return_pending')"
    ).all();
    for (const row of rows) {
        const items = safeJson(row.items_json, []);
        if (items.some(it => Number(it.id) === productId)) return true;
    }
    return false;
}

app.delete('/api/seller/products/:id', auth, allowRole('seller'), (req, res) => {
    const id = Number(req.params.id);
    const current = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!current) {
        return res.status(404).json({ message: '商品不存在' });
    }
    if ((current.seller || 'seller') !== req.user.username) {
        return res.status(403).json({ message: '不能删除其他店铺的商品' });
    }
    if (productInActiveOrders(id)) {
        return res.status(409).json({ message: '该商品还有未完成订单，暂不能删除，可以先下架' });
    }
    // 删除商品时一并清掉它的评价，避免留下无主评价
    db.prepare('DELETE FROM reviews WHERE product_id = ?').run(id);
    db.prepare('DELETE FROM products WHERE id = ? AND seller = ?').run(id, req.user.username);
    logOperation(req, 'product_delete', `商品#${id} ${current.name}`, `删除商品「${current.name}」（评价与轮播图一并清理）`);
    res.json({ message: '商品已删除' });
});

// 卖家订单列表：只返回当前卖家自己店铺的订单，带各状态数量
app.get('/api/seller/orders', auth, allowRole('seller'), (req, res) => {
    settleOrderStates();
    const seller = req.user.username;
    const status = String(req.query.status || '').trim();
    const allowed = ['pending_payment', 'pending', 'shipping', 'completed', 'cancelled', 'return_pending', 'returned'];
    let rows;
    if (allowed.includes(status)) {
        rows = db.prepare(
            `${ORDER_SELECT} WHERE o.seller = ? AND o.status = ? ORDER BY o.id DESC`
        ).all(seller, status);
    } else {
        rows = db.prepare(
            `${ORDER_SELECT} WHERE o.seller = ? ORDER BY o.id DESC`
        ).all(seller);
    }
    res.json({
        orders: rows.map(formatOrder),
        counts: orderCounts(seller),
        deliverDelaySeconds: DELIVER_DELAY_SECONDS,
        autoShipDelaySeconds: AUTO_SHIP_DELAY_SECONDS
    });
});

// 卖家发货：pending -> shipping，并写入预计送达时间（发货后 2 分钟）
app.post('/api/seller/orders/:id/ship', auth, allowRole('seller'), (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
        return res.status(400).json({ message: '订单号有误' });
    }
    settleOrderStates();
    const order = db.prepare('SELECT * FROM orders WHERE id = ? AND seller = ?')
        .get(id, req.user.username);
    if (!order) {
        return res.status(404).json({ message: '订单不存在' });
    }
    if (order.status === 'pending_payment') {
        return res.status(409).json({ message: '买家尚未付款，暂不能发货' });
    }
    if (order.status !== 'pending') {
        if (order.status === 'shipping' && order.carrier === AUTO_SHIP_CARRIER) {
            return res.status(409).json({ message: '商家超时未发货，系统已自动发货，无需重复发货' });
        }
        return res.status(409).json({ message: '该订单当前不是待发货状态，不能重复发货' });
    }
    const carrier = String((req.body && req.body.carrier) || '').trim().slice(0, 20);
    const trackingNo = String((req.body && req.body.trackingNo) || '').trim().slice(0, 40);
    if (trackingNo && !/^[A-Za-z0-9-]{4,40}$/.test(trackingNo)) {
        return res.status(400).json({ message: '运单号格式有误（4~40 位字母、数字或减号）' });
    }
    db.prepare(
        `UPDATE orders
            SET status = 'shipping',
                carrier = ?,
                tracking_no = ?,
                shipped_at = datetime('now', 'localtime'),
                deliver_at = datetime('now', 'localtime', ?)
          WHERE id = ?`
    ).run(carrier, trackingNo, `+${DELIVER_DELAY_SECONDS} seconds`, id);

    const row = db.prepare(`${ORDER_SELECT} WHERE o.id = ?`).get(id);
    logOperation(req, 'order_ship', order.order_no, `卖家发货，订单 ${order.order_no}（快递：${carrier || '未填写'}，运单号：${trackingNo || '未填写'}）`);
    res.json({
        message: `发货成功，预计 ${DELIVER_DELAY_SECONDS} 秒后自动送达`,
        order: formatOrder(row)
    });
});

// 卖家同意退货：return_pending -> returned，同时把库存和销量加回去（优惠券不返还）
app.post('/api/seller/orders/:id/return/approve', auth, allowRole('seller'), (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
        return res.status(400).json({ message: '订单号有误' });
    }
    const order = db.prepare('SELECT * FROM orders WHERE id = ? AND seller = ?')
        .get(id, req.user.username);
    if (!order) {
        return res.status(404).json({ message: '订单不存在' });
    }
    if (order.status !== 'return_pending') {
        return res.status(409).json({ message: '该订单没有待审核的退货申请' });
    }

    const items = safeJson(order.items_json, []);
    db.exec('BEGIN IMMEDIATE');
    try {
        db.prepare(
            `UPDATE orders
                SET status = 'returned',
                    returned_at = datetime('now', 'localtime'),
                    coupon_returned = 0,
                    return_auto = 0
              WHERE id = ?`
        ).run(id);
        const restore = db.prepare(
            `UPDATE products
                SET stock = stock + ?,
                    sales = MAX(0, sales - ?),
                    updated_at = datetime('now', 'localtime')
              WHERE id = ?`
        );
        for (const it of items) {
            restore.run(Number(it.count) || 0, Number(it.count) || 0, Number(it.id));
        }
        db.exec('COMMIT');
    } catch (e) {
        try { db.exec('ROLLBACK'); } catch (e2) { /* 忽略回滚异常 */ }
        return res.status(500).json({ message: '处理退货失败，请稍后重试' });
    }

    const fresh = db.prepare(`${ORDER_SELECT} WHERE o.id = ?`).get(id);
    const isPreDelivery = order.return_from_status === 'pending' || order.return_from_status === 'shipping';
    logOperation(req, 'return_approve', order.order_no, `同意${isPreDelivery ? '退款' : '退货'}，订单 ${order.order_no}，退款 ¥${order.pay_amount}，库存与销量已回补`);
    res.json({
        message: `已同意${isPreDelivery ? '退款' : '退货'}，¥${order.pay_amount} 将原路退回买家`,
        order: formatOrder(fresh),
        couponTip: order.coupon_code ? '活动优惠券不可返还' : ''
    });
});

// 卖家驳回退货 / 退款：return_pending -> 申请前的状态（未发货 / 运输中 / 已送达），记录驳回原因
app.post('/api/seller/orders/:id/return/reject', auth, allowRole('seller'), (req, res) => {
    const id = Number(req.params.id);
    const reason = String((req.body && req.body.reason) || '').trim();
    if (!Number.isFinite(id)) {
        return res.status(400).json({ message: '订单号有误' });
    }
    const order = db.prepare('SELECT * FROM orders WHERE id = ? AND seller = ?')
        .get(id, req.user.username);
    if (!order) {
        return res.status(404).json({ message: '订单不存在' });
    }
    if (order.status !== 'return_pending') {
        return res.status(409).json({ message: '该订单没有待审核的退货申请' });
    }
    const fromStatus = order.return_from_status;
    const restoreStatus = (fromStatus === 'pending' || fromStatus === 'shipping' || fromStatus === 'completed')
        ? fromStatus
        : 'shipping';
    db.prepare(
        `UPDATE orders
            SET status = ?,
                return_reject_reason = ?,
                returned_at = NULL,
                return_from_status = ''
          WHERE id = ?`
    ).run(restoreStatus, reason || '不符合退货条件', id);

    const fresh = db.prepare(`${ORDER_SELECT} WHERE o.id = ?`).get(id);
    const isPreDelivery = fromStatus === 'pending' || fromStatus === 'shipping';
    logOperation(req, 'return_reject', order.order_no, `驳回${isPreDelivery ? '退款' : '退货'}申请，订单 ${order.order_no}，原因：${reason || '不符合退货条件'}，订单恢复为 ${restoreStatus}`);
    res.json({ message: `已驳回${isPreDelivery ? '退款' : '退货'}申请`, order: formatOrder(fresh) });
});

// 卖家工作台统计：只统计当前卖家自己的商品、订单和买家评价
app.get('/api/seller/stats', auth, allowRole('seller'), (req, res) => {
    settleOrderStates();
    const seller = req.user.username;

    const userRow = db.prepare('SELECT shop_name FROM users WHERE username = ?').get(seller);
    const shopName = (userRow && userRow.shop_name) || (seller + '的小店');

    const prod = db.prepare(
        `SELECT COUNT(*) AS total,
                COALESCE(SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END), 0) AS on_sale,
                COALESCE(SUM(CASE WHEN status = 0 THEN 1 ELSE 0 END), 0) AS off_sale,
                COALESCE(SUM(CASE WHEN status = 1 AND stock <= 5 THEN 1 ELSE 0 END), 0) AS low_stock,
                COALESCE(SUM(stock), 0) AS total_stock
           FROM products
          WHERE seller = ?`
    ).get(seller);
    const sales = db.prepare(
        `SELECT COALESCE(SUM(pay_amount), 0) AS amount, COUNT(*) AS count
           FROM orders
          WHERE seller = ?
            AND status IN ('pending', 'shipping', 'completed', 'return_pending')`
    ).get(seller);
    const today = db.prepare(
        `SELECT COUNT(*) AS count, COALESCE(SUM(pay_amount), 0) AS amount
           FROM orders
          WHERE seller = ?
            AND date(created_at) = date('now', 'localtime')
            AND status NOT IN ('returned', 'cancelled', 'pending_payment')`
    ).get(seller);
    const recent = db.prepare(
        `${ORDER_SELECT} WHERE o.seller = ? ORDER BY o.id DESC LIMIT 5`
    ).all(seller);
    // 店铺自己的商品（工作台展示，最多 8 件）
    const productRows = db.prepare(
        `${PRODUCT_SELECT} WHERE p.seller = ? ORDER BY p.id DESC LIMIT 8`
    ).all(seller);
    // 买家对店铺商品的最近评价
    const recentReviews = db.prepare(
        `SELECT r.id, r.product_id, r.username, r.rating, r.content, r.created_at,
                p.name AS product_name
           FROM reviews r
           JOIN products p ON p.id = r.product_id
          WHERE p.seller = ?
          ORDER BY r.id DESC
          LIMIT 5`
    ).all(seller);
    const reviewStat = db.prepare(
        `SELECT COUNT(*) AS count, COALESCE(AVG(r.rating), 0) AS average
           FROM reviews r
           JOIN products p ON p.id = r.product_id
          WHERE p.seller = ?`
    ).get(seller);

    // 近 7 天销售趋势（按创建日期汇总，排除已退货订单）
    const trendRows = db.prepare(
        `SELECT date(created_at) AS d,
                COUNT(*) AS count,
                COALESCE(SUM(pay_amount), 0) AS amount
           FROM orders
          WHERE seller = ?
            AND status NOT IN ('returned', 'cancelled', 'pending_payment')
            AND date(created_at) >= date('now', 'localtime', '-6 days')
          GROUP BY date(created_at)`
    ).all(seller);
    const trendMap = {};
    trendRows.forEach(r => { trendMap[r.d] = r; });
    const trend = [];
    for (let i = 6; i >= 0; i--) {
        const dt = new Date();
        dt.setDate(dt.getDate() - i);
        const p = n => String(n).padStart(2, '0');
        const key = `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
        const hit = trendMap[key];
        trend.push({
            date: key,
            label: `${p(dt.getMonth() + 1)}-${p(dt.getDate())}`,
            amount: hit ? round2(hit.amount) : 0,
            count: hit ? hit.count : 0
        });
    }
    // 已退货退款金额
    const refund = db.prepare(
        `SELECT COUNT(*) AS count, COALESCE(SUM(pay_amount), 0) AS amount
           FROM orders
          WHERE seller = ? AND status = 'returned'`
    ).get(seller);
    // 热销 / 滞销商品（按累计销量）
    const hotProducts = db.prepare(
        `${PRODUCT_SELECT} WHERE p.seller = ? ORDER BY p.sales DESC, p.id DESC LIMIT 5`
    ).all(seller).map(row => formatProduct(row, { buyer: false }));
    const slowProducts = db.prepare(
        `${PRODUCT_SELECT} WHERE p.seller = ? ORDER BY p.sales ASC, p.stock DESC, p.id DESC LIMIT 5`
    ).all(seller).map(row => formatProduct(row, { buyer: false }));
    // 在售且库存 ≤ 5 件的预警商品
    const lowStockList = db.prepare(
        `${PRODUCT_SELECT} WHERE p.seller = ? AND p.status = 1 AND p.stock <= 5 ORDER BY p.stock ASC LIMIT 8`
    ).all(seller).map(row => formatProduct(row, { buyer: false }));

    res.json({
        shopName: shopName,
        products: {
            total: prod.total,
            onSale: prod.on_sale,
            offSale: prod.off_sale,
            lowStock: prod.low_stock,
            totalStock: prod.total_stock
        },
        ...stockMeta(),
        orders: orderCounts(seller),
        salesAmount: sales.amount,
        salesCount: sales.count,
        todayOrders: today.count,
        todayAmount: today.amount,
        refundAmount: round2(refund.amount),
        refundCount: refund.count,
        trend: trend,
        hotProducts: hotProducts,
        slowProducts: slowProducts,
        lowStockList: lowStockList,
        recentOrders: recent.map(formatOrder),
        productList: productRows.map(row => formatProduct(row, { buyer: false })),
        recentReviews: recentReviews.map(r => ({
            id: r.id,
            productId: r.product_id,
            productName: r.product_name,
            username: r.username,
            rating: r.rating,
            content: r.content,
            createdAt: r.created_at
        })),
        reviewCount: reviewStat.count,
        reviewAvg: reviewStat.count > 0 ? Math.round(reviewStat.average * 10) / 10 : 0
    });
});

// 把前端传来的有效期整理成数据库格式（YYYY-MM-DD HH:MM:SS）；空表示不限制
function normalizeValidUntil(input){
    if (input === undefined) return { skip: true };
    const raw = String(input == null ? '' : input).trim();
    if (!raw) return { value: null };
    const s = raw.replace('T', ' ').slice(0, 19);
    if (!/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}(:\d{2})?)?$/.test(s)) {
        return { error: '有效期格式有误，请使用 YYYY-MM-DD HH:mm 格式' };
    }
    let full = s;
    if (full.length === 10) full += ' 23:59:59';
    else if (full.length === 16) full += ':00';
    if (full <= localNowStr()) {
        return { error: '有效期必须晚于当前时间' };
    }
    return { value: full };
}

// 卖家优惠券列表：只列出当前店铺自己的优惠券（带已领取 / 已使用数量）
app.get('/api/seller/coupons', auth, allowRole('seller'), (req, res) => {
    const seller = req.user.username;
    const rows = db.prepare(
        `SELECT c.*,
                (SELECT COUNT(*) FROM coupon_usages u WHERE u.code = c.code) AS used_count,
                (SELECT COUNT(*) FROM coupon_claims cl WHERE cl.code = c.code) AS claimed_count
           FROM coupons c
          WHERE c.seller = ?
          ORDER BY c.code ASC`
    ).all(seller);
    res.json({
        coupons: rows.map(r => ({
            code: r.code,
            amount: r.amount,
            minAmount: r.min_amount,
            perUserLimit: r.per_user_limit,
            enabled: !!r.enabled,
            remark: r.remark || '',
            seller: r.seller,
            shopName: shopNameOf(r.seller),
            validUntil: r.valid_until || '',
            totalStock: r.total_stock == null ? -1 : Number(r.total_stock),
            claimedCount: r.claimed_count,
            remaining: r.total_stock != null && Number(r.total_stock) >= 0
                ? Math.max(0, Number(r.total_stock) - r.claimed_count) : -1,
            expired: couponExpired(r),
            usedCount: r.used_count
        }))
    });
});

// 新增优惠券（自动归属当前卖家店铺，可设有效期与发放数量）
app.post('/api/seller/coupons', auth, allowRole('seller'), (req, res) => {
    const seller = req.user.username;
    const b = req.body || {};
    const code = String(b.code || '').trim();
    const amount = Number(b.amount);
    const minAmount = Number(b.minAmount || 0);
    const perUserLimit = Number(b.perUserLimit || 1);
    const remark = String(b.remark || '').trim();

    if (!/^[A-Za-z0-9_-]{2,24}$/.test(code)) {
        return res.status(400).json({ message: '优惠码只能由 2~24 位字母、数字、下划线或减号组成' });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({ message: '请填写正确的优惠面额' });
    }
    if (!Number.isFinite(minAmount) || minAmount < 0) {
        return res.status(400).json({ message: '使用门槛不能小于 0' });
    }
    if (!Number.isFinite(perUserLimit) || perUserLimit < 1 || !Number.isInteger(perUserLimit)) {
        return res.status(400).json({ message: '每人限用次数必须是不小于 1 的整数' });
    }
    const valid = normalizeValidUntil(b.validUntil);
    if (valid.error) return res.status(400).json({ message: valid.error });
    const validUntil = valid.skip || valid.value === null ? null : valid.value;
    const totalStockRaw = b.totalStock === undefined || b.totalStock === '' || b.totalStock === null
        ? -1 : Number(b.totalStock);
    if (!Number.isInteger(totalStockRaw) || totalStockRaw < -1) {
        return res.status(400).json({ message: '发放数量必须是不小于 1 的整数，留空表示不限量' });
    }
    const exists = db.prepare('SELECT code FROM coupons WHERE code = ?').get(code);
    if (exists) {
        return res.status(409).json({ message: '该优惠码已存在' });
    }
    db.prepare(
        `INSERT INTO coupons (code, amount, min_amount, per_user_limit, enabled, remark, seller, valid_until, total_stock)
         VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)`
    ).run(code, amount, minAmount, perUserLimit, remark, seller, validUntil, totalStockRaw);

    res.json({ message: '本店优惠券已创建' });
});

// 修改优惠券（启用/停用、面额、门槛、限用次数、备注、有效期、发放数量）；只能改本店铺的券
app.patch('/api/seller/coupons/:code', auth, allowRole('seller'), (req, res) => {
    const code = String(req.params.code || '').trim();
    const current = db.prepare('SELECT * FROM coupons WHERE code = ?').get(code);
    if (!current) {
        return res.status(404).json({ message: '优惠券不存在' });
    }
    if ((current.seller || '') !== req.user.username) {
        return res.status(403).json({ message: '只能管理本店铺的优惠券' });
    }
    const b = req.body || {};
    const enabled = b.enabled === undefined ? current.enabled : (b.enabled ? 1 : 0);
    const amount = b.amount === undefined ? current.amount : Number(b.amount);
    const minAmount = b.minAmount === undefined ? current.min_amount : Number(b.minAmount);
    const perUserLimit = b.perUserLimit === undefined ? current.per_user_limit : Number(b.perUserLimit);
    const remark = b.remark === undefined ? current.remark : String(b.remark || '').trim();

    if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({ message: '请填写正确的优惠面额' });
    }
    if (!Number.isFinite(minAmount) || minAmount < 0) {
        return res.status(400).json({ message: '使用门槛不能小于 0' });
    }
    if (!Number.isFinite(perUserLimit) || perUserLimit < 1 || !Number.isInteger(perUserLimit)) {
        return res.status(400).json({ message: '每人限用次数必须是不小于 1 的整数' });
    }
    const valid = normalizeValidUntil(b.validUntil);
    if (valid.error) return res.status(400).json({ message: valid.error });
    const validUntil = valid.skip ? current.valid_until : valid.value;
    let totalStock = current.total_stock == null ? -1 : Number(current.total_stock);
    if (b.totalStock !== undefined) {
        totalStock = (b.totalStock === '' || b.totalStock === null) ? -1 : Number(b.totalStock);
        if (!Number.isInteger(totalStock) || totalStock < -1) {
            return res.status(400).json({ message: '发放数量必须是不小于 1 的整数，留空表示不限量' });
        }
    }
    db.prepare(
        `UPDATE coupons
            SET amount = ?, min_amount = ?, per_user_limit = ?, enabled = ?, remark = ?,
                valid_until = ?, total_stock = ?
          WHERE code = ? AND seller = ?`
    ).run(amount, minAmount, perUserLimit, enabled, remark, validUntil, totalStock, code, req.user.username);

    res.json({ message: enabled ? '优惠券已启用' : '优惠券已停用' });
});

// 删除优惠券（已有使用记录的不能删，只能停用；只能删本店铺的券）
app.delete('/api/seller/coupons/:code', auth, allowRole('seller'), (req, res) => {
    const code = String(req.params.code || '').trim();
    const current = db.prepare('SELECT * FROM coupons WHERE code = ?').get(code);
    if (!current) {
        return res.status(404).json({ message: '优惠券不存在' });
    }
    if ((current.seller || '') !== req.user.username) {
        return res.status(403).json({ message: '只能管理本店铺的优惠券' });
    }
    const used = db.prepare('SELECT COUNT(*) AS c FROM coupon_usages WHERE code = ?').get(code).c;
    if (used > 0) {
        return res.status(409).json({ message: '该优惠券已有使用记录，不能删除，可以改为停用' });
    }
    db.prepare('DELETE FROM coupons WHERE code = ? AND seller = ?').run(code, req.user.username);
    res.json({ message: '优惠券已删除' });
});

/* ------------------------- 买家咨询 / 售后消息 ------------------------- */

function formatMessage(row) {
    return {
        id: row.id,
        conversationId: row.conversation_id,
        sender: row.sender,
        role: row.role === 'seller' ? 'seller' : 'buyer',
        content: row.content,
        createdAt: row.created_at
    };
}

function listMessages(conversationId) {
    return db.prepare(
        'SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC'
    ).all(conversationId).map(formatMessage);
}

function getConversationRow(id) {
    return db.prepare(
        `SELECT c.*,
                u.shop_name AS shop_name,
                p.name AS product_name,
                p.image AS product_image,
                p.cost AS product_cost,
                p.return_policy AS product_return_policy,
                o.order_no AS order_no,
                o.status AS order_status,
                o.pay_amount AS order_pay_amount,
                (SELECT m.content FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_content,
                (SELECT m.role FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_role,
                (SELECT m.created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_at,
                (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count
           FROM conversations c
           LEFT JOIN users u ON u.username = c.seller
           LEFT JOIN products p ON p.id = c.product_id
           LEFT JOIN orders o ON o.id = c.order_id
          WHERE c.id = ?`
    ).get(id);
}

// 会话输出：isSeller 决定返回哪一方的未读数与标题
function formatConversation(row, isSeller) {
    const topic = row.order_id ? 'order' : 'product';
    const policy = productPolicyOf(row.product_return_policy);
    const orderNo = row.order_no || '';
    const title = topic === 'order'
        ? ('订单 ' + (orderNo || row.title || '咨询'))
        : (row.product_name || row.title || '商品咨询');
    return {
        id: row.id,
        buyer: row.buyer,
        seller: row.seller,
        shopName: row.shop_name || row.seller || '',
        topic: topic,
        productId: row.product_id || null,
        orderId: row.order_id || null,
        title: title,
        product: row.product_id ? {
            id: row.product_id,
            name: row.product_name || row.title || '商品',
            image: row.product_image || '',
            cost: row.product_cost == null ? null : Number(row.product_cost),
            returnPolicy: policy,
            returnPolicyText: policy === 'seven_days' ? '7 天无理由退货' : '退货需商家同意'
        } : null,
        order: row.order_id ? {
            id: row.order_id,
            orderNo: orderNo,
            status: row.order_status || '',
            payAmount: row.order_pay_amount == null ? 0 : Number(row.order_pay_amount)
        } : null,
        lastMessage: row.last_content ? {
            content: row.last_content,
            role: row.last_role === 'seller' ? 'seller' : 'buyer',
            createdAt: row.last_at
        } : null,
        messageCount: Number(row.message_count || 0),
        unread: Number(isSeller ? row.seller_unread : row.buyer_unread) || 0,
        createdAt: row.created_at,
        updatedAt: row.updated_at
    };
}

function markConversationRead(id, isSeller) {
    if (isSeller) {
        db.prepare('UPDATE conversations SET seller_unread = 0 WHERE id = ?').run(id);
    } else {
        db.prepare('UPDATE conversations SET buyer_unread = 0 WHERE id = ?').run(id);
    }
}

// 我的会话列表（买家看自己发起的，卖家看自己店铺收到的）
app.get('/api/conversations', auth, (req, res) => {
    const isSeller = req.user.role === 'seller';
    const uname = req.user.username;
    const rows = db.prepare(
        isSeller
            ? `SELECT c.* FROM conversations c WHERE c.seller = ? ORDER BY c.updated_at DESC, c.id DESC`
            : `SELECT c.* FROM conversations c WHERE c.buyer = ? ORDER BY c.updated_at DESC, c.id DESC`
    ).all(uname).map(r => getConversationRow(r.id)).filter(Boolean);
    const conversations = rows.map(r => formatConversation(r, isSeller));
    const unread = conversations.reduce((sum, c) => sum + (Number(c.unread) || 0), 0);
    res.json({ conversations: conversations, unread: unread });
});

// 未读消息数（顶部导航红点）
app.get('/api/messages/unread', auth, (req, res) => {
    const isSeller = req.user.role === 'seller';
    const uname = req.user.username;
    const row = db.prepare(
        `SELECT COALESCE(SUM(${isSeller ? 'seller_unread' : 'buyer_unread'}), 0) AS unread,
                COUNT(*) AS conversations
           FROM conversations
          WHERE ${isSeller ? 'seller' : 'buyer'} = ?`
    ).get(uname);
    res.json({ unread: Number(row.unread) || 0, conversations: Number(row.conversations) || 0 });
});

// 买家发起咨询：购买前传 productId（售前咨询），购买后传 orderId（订单售后）；同一对象自动复用会话
app.post('/api/conversations', auth, allowRole('buyer'), (req, res) => {
    const buyer = req.user.username;
    const b = req.body || {};
    const orderId = b.orderId === undefined || b.orderId === null || b.orderId === ''
        ? null : Number(b.orderId);
    const productId = b.productId === undefined || b.productId === null || b.productId === ''
        ? null : Number(b.productId);

    let seller = '';
    let pid = null;
    let oid = null;
    let title = '';

    if (orderId !== null) {
        if (!Number.isFinite(orderId)) {
            return res.status(400).json({ message: '订单号有误' });
        }
        const order = db.prepare('SELECT * FROM orders WHERE id = ? AND username = ?')
            .get(orderId, buyer);
        if (!order) {
            return res.status(404).json({ message: '订单不存在或不属于当前账号' });
        }
        seller = order.seller || 'seller';
        oid = order.id;
        title = '订单 ' + order.order_no;
        const items = safeJson(order.items_json, []);
        const firstId = items.length ? Number(items[0].id) : NaN;
        pid = Number.isFinite(firstId) ? firstId : null;
    } else if (productId !== null) {
        if (!Number.isFinite(productId)) {
            return res.status(400).json({ message: '商品编号有误' });
        }
        const p = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
        if (!p) {
            return res.status(404).json({ message: '商品不存在或已下架' });
        }
        seller = p.seller || 'seller';
        pid = p.id;
        title = p.name;
    } else {
        return res.status(400).json({ message: '请指定要咨询的商品或订单' });
    }

    let conv = oid !== null
        ? db.prepare(
            'SELECT * FROM conversations WHERE buyer = ? AND seller = ? AND order_id = ?'
        ).get(buyer, seller, oid)
        : db.prepare(
            'SELECT * FROM conversations WHERE buyer = ? AND seller = ? AND product_id = ? AND order_id IS NULL'
        ).get(buyer, seller, pid);

    let created = false;
    if (!conv) {
        const info = db.prepare(
            'INSERT INTO conversations (buyer, seller, product_id, order_id, title) VALUES (?, ?, ?, ?, ?)'
        ).run(buyer, seller, pid, oid, title);
        conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(Number(info.lastInsertRowid));
        created = true;
    }

    markConversationRead(conv.id, false);
    const fresh = getConversationRow(conv.id);
    res.json({
        message: created ? '已发起咨询，请给卖家留言' : '已打开咨询会话',
        created: created,
        conversation: formatConversation(fresh, false),
        messages: listMessages(conv.id)
    });
});

// 会话详情 + 消息列表（打开即把当前角色未读清零）
app.get('/api/conversations/:id', auth, (req, res) => {
    const id = Number(req.params.id);
    const isSeller = req.user.role === 'seller';
    const uname = req.user.username;
    if (!Number.isFinite(id)) {
        return res.status(400).json({ message: '会话编号有误' });
    }
    const row = getConversationRow(id);
    if (!row || (isSeller ? row.seller !== uname : row.buyer !== uname)) {
        return res.status(404).json({ message: '会话不存在或无权查看' });
    }
    markConversationRead(id, isSeller);
    const fresh = getConversationRow(id);
    res.json({
        conversation: formatConversation(fresh, isSeller),
        messages: listMessages(id)
    });
});

// 轮询新消息（同时把当前角色未读清零）
app.get('/api/conversations/:id/messages', auth, (req, res) => {
    const id = Number(req.params.id);
    const isSeller = req.user.role === 'seller';
    const uname = req.user.username;
    if (!Number.isFinite(id)) {
        return res.status(400).json({ message: '会话编号有误' });
    }
    const row = getConversationRow(id);
    if (!row || (isSeller ? row.seller !== uname : row.buyer !== uname)) {
        return res.status(404).json({ message: '会话不存在或无权查看' });
    }
    markConversationRead(id, isSeller);
    const fresh = getConversationRow(id);
    res.json({
        conversation: formatConversation(fresh, isSeller),
        messages: listMessages(id)
    });
});

// 发送消息：会话双方都可发送，自动给对方累加未读
app.post('/api/conversations/:id/messages', auth, (req, res) => {
    const id = Number(req.params.id);
    const isSeller = req.user.role === 'seller';
    const uname = req.user.username;
    if (!Number.isFinite(id)) {
        return res.status(400).json({ message: '会话编号有误' });
    }
    const row = getConversationRow(id);
    if (!row || (isSeller ? row.seller !== uname : row.buyer !== uname)) {
        return res.status(404).json({ message: '会话不存在或无权发送消息' });
    }
    const content = String((req.body && req.body.content) || '').trim();
    if (!content) {
        return res.status(400).json({ message: '请输入消息内容' });
    }
    if (content.length > 500) {
        return res.status(400).json({ message: '单条消息不能超过 500 字' });
    }
    const role = isSeller ? 'seller' : 'buyer';
    const info = db.prepare(
        'INSERT INTO messages (conversation_id, sender, role, content) VALUES (?, ?, ?, ?)'
    ).run(id, uname, role, content);
    if (isSeller) {
        db.prepare(
            `UPDATE conversations
                SET updated_at = datetime('now', 'localtime'),
                    buyer_unread = buyer_unread + 1,
                    seller_unread = 0
              WHERE id = ?`
        ).run(id);
    } else {
        db.prepare(
            `UPDATE conversations
                SET updated_at = datetime('now', 'localtime'),
                    seller_unread = seller_unread + 1,
                    buyer_unread = 0
              WHERE id = ?`
        ).run(id);
    }
    const msgRow = db.prepare('SELECT * FROM messages WHERE id = ?').get(Number(info.lastInsertRowid));
    const fresh = getConversationRow(id);
    res.json({
        message: '消息已发送',
        messageData: formatMessage(msgRow),
        conversation: formatConversation(fresh, isSeller)
    });
});

/* ------------------------------ 静态资源 ------------------------------ */

// 未匹配到的 /api 路径统一返回 404（不落到前端 index.html）
app.use('/api', (req, res) => {
    res.status(404).json({ message: '接口不存在：' + req.method + ' ' + req.originalUrl });
});

// 商品图片（src/images 目录），卖家新增商品时可从这里选图
app.use('/images', express.static(IMAGE_DIR, {
    maxAge: '7d'
}));

// 评价晒图上传目录
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
app.use('/uploads', express.static(UPLOAD_DIR, {
    maxAge: '7d'
}));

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

// 全局异常处理：统一转成 { code, message, data } 结构，同时避免把堆栈泄露给前端
app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    console.error('[全局异常]', req.method, req.originalUrl, (err && err.stack) || err);
    let status = 500;
    let message = '服务器内部错误，请稍后重试';
    if (err && err.type === 'entity.parse.failed') {
        status = 400;
        message = '请求体 JSON 格式有误';
    } else if (err && err.type === 'entity.too.large') {
        status = 413;
        message = '请求内容过大';
    } else if (err && err.code === 'ERR_SQLITE_ERROR') {
        status = 500;
        message = '数据操作失败，请稍后重试';
    }
    if (res.writableEnded) return;
    res.status(status).json({ message: message, requestId: req.requestId || '' });
});

// 兜底：未捕获的 Promise 异常只记录日志，不直接退出进程
process.on('unhandledRejection', (reason) => {
    console.error('[未处理的 Promise 异常]', reason);
});
process.on('uncaughtException', (err) => {
    console.error('[未捕获异常]', (err && err.stack) || err);
});

const server = app.listen(PORT, () => {
    console.log(`服务已启动: http://localhost:${PORT}`);
    console.log(`数据库文件: ${DB_FILE}`);
    console.log('演示卖家账号（密码均为 seller123）: seller / seller2 / seller3');
    startStockAutoRefresh();
    const intervalText = STOCK_REFRESH_SECONDS >= 60 && STOCK_REFRESH_SECONDS % 60 === 0
        ? (STOCK_REFRESH_SECONDS / 60) + ' 分钟'
        : STOCK_REFRESH_SECONDS + ' 秒';
    console.log(`库存随机刷新已开启：每 ${intervalText}更新一次（范围 ${STOCK_MIN}~${STOCK_MAX} 件）`);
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
