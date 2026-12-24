'use strict';
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const { loadDb, saveDb, generateSalt, hashPassword, verifyPassword, nowVN } = require('./db');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const db = loadDb();

app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ==================== REAL-TIME SSE BROADCAST ====================
const sseClients = new Set();
function broadcastSync(scope, extra = {}) {
  const payload = JSON.stringify({ type: 'sync', scope, ts: Date.now(), ...extra });
  for (const res of sseClients) {
    try { res.write(`data: ${payload}\n\n`); } catch (_) { sseClients.delete(res); }
  }
}

// Keep-alive ping every 25s
setInterval(() => {
  for (const res of sseClients) {
    try { res.write(': ping\n\n'); } catch (_) { sseClients.delete(res); }
  }
}, 25000);

// ==================== HELPERS & AUTH MIDDLEWARE ====================
function sanitizeSlug(raw) {
  return String(raw || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_-]/g, '').slice(0, 24) || 'member';
}

function publicUserCard(u) {
  const postCount = db.posts.filter(p => p.author === u.username).length;
  return {
    username: u.username,
    slug: u.slug || sanitizeSlug(u.username),
    role: u.role,
    bio: u.bio || '',
    avatarMode: u.avatarMode || '3d',
    avatar: u.avatar || '',
    avatar3d: u.avatar3d || null,
    profileFrame: u.profileFrame || 'neon',
    coverPreset: u.coverPreset || 'cosmic',
    coverImage: u.coverImage || '',
    vipEffect: u.vipEffect || 'none',
    joinedAt: u.joinedAt || '',
    stats: { orderCount: (u.orders || []).length, postCount }
  };
}

function safeSelfUser(u) {
  return {
    username: u.username,
    slug: u.slug || sanitizeSlug(u.username),
    email: u.email || '',
    balance: Number(u.balance || 0),
    role: u.role || 'member',
    locked: Boolean(u.locked),
    bio: u.bio || '',
    avatarMode: u.avatarMode || '3d',
    avatar: u.avatar || '',
    avatar3d: u.avatar3d || null,
    profileFrame: u.profileFrame || 'neon',
    coverPreset: u.coverPreset || 'cosmic',
    coverImage: u.coverImage || '',
    vipEffect: u.vipEffect || 'none',
    joinedAt: u.joinedAt || '',
    orders: u.orders || [],
    logs: u.logs || []
  };
}

function publicProduct(p) {
  return {
    id: p.id, title: p.title, category: p.category, price: p.price,
    level: p.level, beli: p.beli, fruit: p.fruit, sword: p.sword || 'CDK',
    race: p.race || 'V4', warranty: p.warranty, sold: Boolean(p.sold),
    image: p.image || ''
  };
}

function getToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return req.headers['x-auth-token'] || '';
}

function requireAuth(req, res, next) {
  const token = getToken(req);
  const sess = token && db.sessions[token];
  if (!sess || !db.users[sess.username]) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để thực hiện thao tác này.' });
  }
  const user = db.users[sess.username];
  if (user.locked) {
    return res.status(403).json({ error: 'Tài khoản của bạn đang bị khóa.' });
  }
  req.user = user;
  req.token = token;
  next();
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Chỉ tài khoản Admin mới có quyền truy cập.' });
    }
    next();
  });
}

// ==================== HEALTH & SSE ====================
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'Tạp Hóa Shop Hải API',
    mode: 'multi-device-live',
    clientsOnline: sseClients.size,
    productsCount: db.products.length,
    usersCount: Object.keys(db.users).length,
    ts: Date.now()
  });
});

app.get('/api/events', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  res.write(`data: ${JSON.stringify({ type: 'connected', ts: Date.now() })}\n\n`);
  sseClients.add(res);
  req.on('close', () => sseClients.delete(res));
});

// ==================== PUBLIC BOOTSTRAP & PROFILES ====================
app.get('/api/bootstrap', (req, res) => {
  const token = getToken(req);
  const sess = token && db.sessions[token];
  const currentUser = sess && db.users[sess.username] ? safeSelfUser(db.users[sess.username]) : null;
  res.json({
    siteSettings: db.siteSettings,
    products: db.products.map(p => (currentUser && currentUser.role === 'admin') ? p : publicProduct(p)),
    reviews: db.reviews.filter(r => r.status === 'approved'),
    posts: db.posts,
    coupons: db.coupons.filter(c => c.active).map(c => ({ code: c.code, discountPct: c.discountPct || c.percent || 10, active: c.active, used: c.used || 0 })),
    hub: {
      socialFeed: db.hub.socialFeed,
      clans: db.hub.clans,
      warranties: db.hub.warranties.length,
      preorders: db.hub.preorders.length,
      waitlist: db.hub.waitlist.length
    },
    currentUser
  });
});

function handlePublicProfile(req, res) {
  const target = sanitizeSlug(req.params.slug);
  const found = Object.values(db.users).find(
    u => sanitizeSlug(u.slug || u.username) === target || u.username.toLowerCase() === target
  );
  if (!found) return res.status(404).json({ error: 'Không tìm thấy trang cá nhân.' });
  res.json({ profile: publicUserCard(found), siteSettings: db.siteSettings });
}
app.get('/api/public/@:slug', handlePublicProfile);
app.get('/api/public/u/:slug', handlePublicProfile);

// ==================== AUTH ====================
app.post('/api/auth/register', (req, res) => {
  const username = String(req.body.username || '').trim();
  const email = String(req.body.email || '').trim();
  const password = String(req.body.password || '');
  if (username.length < 3 || username.length > 24 || !/^[a-zA-Z0-9_]+$/.test(username)) {
    return res.status(400).json({ error: 'Tên đăng nhập 3–24 ký tự (chỉ chữ, số, _).' });
  }
  if (!email.includes('@')) return res.status(400).json({ error: 'Email không hợp lệ.' });
  if (password.length < 4) return res.status(400).json({ error: 'Mật khẩu tối thiểu 4 ký tự.' });
  if (db.users[username]) return res.status(409).json({ error: 'Tên đăng nhập đã tồn tại.' });

  const salt = generateSalt(16);
  const user = {
    username, slug: sanitizeSlug(username), email, salt,
    passwordHash: hashPassword(password, salt),
    balance: 0, role: 'member', locked: false,
    bio: 'Thành viên mới của Tạp Hóa Shop Hải',
    avatarMode: '3d', avatar: '',
    avatar3d: { style: 'cyber', skin: '#f2c9a0', hairStyle: 'spiky', hairColor: '#38bdf8', eyes: 'neon', outfitColor: '#0f172a', accentColor: '#38bdf8', accessory: 'crown', aura: true, auraColor: '#38bdf8', autoRotate: true },
    profileFrame: 'neon', coverPreset: 'cosmic', coverImage: '', vipEffect: 'none',
    joinedAt: nowVN(), orders: [],
    logs: [{ id: 'LG-' + Date.now(), time: nowVN(), type: 'auth', title: 'Đăng ký tài khoản', detail: 'Tạo tài khoản trên máy chủ thật', status: 'success' }]
  };
  db.users[username] = user;
  const token = crypto.randomBytes(24).toString('hex');
  db.sessions[token] = { username, createdAt: Date.now() };
  saveDb(db);
  broadcastSync('users');
  res.json({ token, user: safeSelfUser(user) });
});

app.post('/api/auth/login', (req, res) => {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  const user = db.users[username];
  if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
    return res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu.' });
  }
  if (user.locked) return res.status(403).json({ error: 'Tài khoản này đã bị khóa.' });
  const token = crypto.randomBytes(24).toString('hex');
  db.sessions[token] = { username, createdAt: Date.now() };
  user.logs = [{ id: 'LG-' + Date.now(), time: nowVN(), type: 'auth', title: 'Đăng nhập', detail: 'Đăng nhập từ thiết bị mới', status: 'success' }, ...(user.logs || []).slice(0, 49)];
  saveDb(db);
  res.json({ token, user: safeSelfUser(user) });
});

app.post('/api/auth/logout', (req, res) => {
  const token = getToken(req);
  if (token && db.sessions[token]) { delete db.sessions[token]; saveDb(db); }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: safeSelfUser(req.user) });
});

app.post('/api/auth/password', requireAuth, (req, res) => {
  const { oldPassword, newPassword } = req.body || {};
  if (!verifyPassword(oldPassword, req.user.salt, req.user.passwordHash)) {
    return res.status(400).json({ error: 'Mật khẩu cũ không đúng.' });
  }
  if (!newPassword || String(newPassword).length < 4) {
    return res.status(400).json({ error: 'Mật khẩu mới tối thiểu 4 ký tự.' });
  }
  req.user.salt = generateSalt(16);
  req.user.passwordHash = hashPassword(newPassword, req.user.salt);
  saveDb(db);
  res.json({ ok: true });
});

// ==================== PROFILE CUSTOMIZATION (REAL MULTI-DEVICE) ====================
app.patch('/api/profile', requireAuth, (req, res) => {
  const allowed = ['bio', 'avatarMode', 'avatar', 'avatar3d', 'profileFrame', 'coverPreset', 'coverImage', 'vipEffect'];
  for (const key of allowed) {
    if (req.body[key] !== undefined) req.user[key] = req.body[key];
  }
  if (req.body.slug !== undefined) {
    const desired = sanitizeSlug(req.body.slug);
    const conflict = Object.values(db.users).find(x => x.username !== req.user.username && sanitizeSlug(x.slug || x.username) === desired);
    if (conflict) return res.status(409).json({ error: 'Đường dẫn URL này đã có người sử dụng.' });
    req.user.slug = desired;
  }
  req.user.logs = [{ id: 'LG-' + Date.now(), time: nowVN(), type: 'profile', title: 'Cập nhật hồ sơ', detail: 'Đồng bộ lên máy chủ', status: 'success' }, ...(req.user.logs || []).slice(0, 49)];
  saveDb(db);
  broadcastSync('profile', { slug: req.user.slug });
  res.json({ user: safeSelfUser(req.user) });
});

app.post('/api/topup/request', requireAuth, (req, res) => {
  const amount = Math.max(0, Number(req.body.amount || 0));
  const content = String(req.body.content || '');
  req.user.logs = [{ id: 'TP-' + Date.now(), time: nowVN(), type: 'topup', title: `Yêu cầu nạp ${amount.toLocaleString('vi-VN')} VNĐ`, detail: `Nội dung: ${content} (Chờ đối soát)`, status: 'pending' }, ...(req.user.logs || []).slice(0, 49)];
  saveDb(db);
  res.json({ ok: true, user: safeSelfUser(req.user) });
});

// ==================== ORDERS / REVIEWS / COMMUNITY ====================
app.post('/api/orders/buy', requireAuth, (req, res) => {
  const { productId, couponCode } = req.body || {};
  const prod = db.products.find(p => p.id === productId);
  if (!prod || prod.sold) return res.status(404).json({ error: 'Tài khoản này không còn hàng.' });

  let finalPrice = Number(prod.price);
  if (couponCode) {
    const cp = db.coupons.find(c => c.code.toUpperCase() === String(couponCode).trim().toUpperCase() && c.active);
    if (cp) { const pct = Number(cp.discountPct || cp.percent || 0); finalPrice = Math.max(0, Math.round(finalPrice * (100 - pct) / 100)); cp.used = (cp.used || 0) + 1; }
  }
  if (Number(req.user.balance || 0) < finalPrice) {
    return res.status(400).json({ error: 'Số dư không đủ để mua tài khoản này.' });
  }

  req.user.balance -= finalPrice;
  prod.sold = true;
  const order = {
    id: 'DH-' + Date.now().toString().slice(-6),
    username: req.user.username,
    productId: prod.id,
    title: prod.title,
    price: finalPrice,
    status: 'completed',
    demoUser: prod.demoUser,
    demoPass: prod.demoPass,
    time: nowVN()
  };
  db.orders.unshift(order);
  req.user.orders = [order, ...(req.user.orders || [])];
  req.user.logs = [{ id: 'BY-' + Date.now(), time: nowVN(), type: 'order', title: `Mua ${prod.title}`, detail: `Trừ ${finalPrice.toLocaleString('vi-VN')} VNĐ`, status: 'success' }, ...(req.user.logs || []).slice(0, 49)];
  db.hub.txLogs.unshift({ id: 'TX-' + Date.now(), user: req.user.username, type: 'Mua acc', detail: prod.title, delta: -finalPrice, time: nowVN() });
  saveDb(db);
  broadcastSync('products');
  broadcastSync('orders');
  res.json({ order, user: safeSelfUser(req.user) });
});

app.post('/api/reviews', requireAuth, (req, res) => {
  const content = String(req.body.content || req.body.text || '').trim().slice(0, 400);
  const stars = Math.min(5, Math.max(1, Number(req.body.stars || req.body.rating || 5)));
  if (!content) return res.status(400).json({ error: 'Vui lòng nhập nội dung đánh giá.' });
  const rev = { id: 'RV-' + Date.now(), author: req.user.username, stars, content, status: req.user.role === 'admin' ? 'approved' : 'pending', time: nowVN() };
  db.reviews.unshift(rev);
  saveDb(db);
  broadcastSync('reviews');
  res.json({ review: rev });
});

app.post('/api/posts', requireAuth, (req, res) => {
  const text = String(req.body.text || '').trim().slice(0, 600);
  if (!text) return res.status(400).json({ error: 'Nội dung bài viết trống.' });
  const post = { id: 'PT-' + Date.now(), author: req.user.username, text, likes: 0, time: nowVN(), comments: [] };
  db.posts.unshift(post);
  saveDb(db);
  broadcastSync('posts');
  res.json({ post });
});

app.post('/api/posts/:id/like', requireAuth, (req, res) => {
  const p = db.posts.find(x => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: 'Không tìm thấy bài viết.' });
  p.likes = Number(p.likes || 0) + 1;
  saveDb(db);
  broadcastSync('posts');
  res.json({ post: p });
});

app.delete('/api/posts/:id', requireAuth, (req, res) => {
  const idx = db.posts.findIndex(x => x.id === req.params.id);
  if (idx < 0) return res.status(404).json({ error: 'Không tìm thấy bài viết.' });
  if (db.posts[idx].author !== req.user.username && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Không có quyền xóa bài viết này.' });
  }
  db.posts.splice(idx, 1);
  saveDb(db);
  broadcastSync('posts');
  res.json({ ok: true });
});

// ==================== HUB REAL ENDPOINTS ====================
app.get('/api/hub', (req, res) => res.json({ hub: db.hub }));

app.post('/api/hub/social', requireAuth, (req, res) => {
  const text = String(req.body.text || '').trim().slice(0, 300);
  if (!text) return res.status(400).json({ error: 'Nội dung trống.' });
  const item = { id: 'SC-' + Date.now(), user: req.user.username, tag: req.body.tag || 'Status', text, likes: 0, time: nowVN() };
  db.hub.socialFeed.unshift(item);
  saveDb(db); broadcastSync('hub');
  res.json({ item });
});

app.post('/api/hub/clans', requireAuth, (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 40);
  if (!name) return res.status(400).json({ error: 'Nhập tên Clan.' });
  const clan = { id: 'CL-' + Date.now(), name, leader: req.user.username, members: [req.user.username], points: 100 };
  db.hub.clans.unshift(clan);
  saveDb(db); broadcastSync('hub');
  res.json({ clan });
});

app.post('/api/hub/gift/redeem', requireAuth, (req, res) => {
  const code = String(req.body.code || '').trim().toUpperCase();
  const amount = db.hub.giftCatalog[code];
  if (!amount) return res.status(404).json({ error: 'Mã thẻ không tồn tại.' });
  if (db.hub.giftRedeemed[code]) return res.status(409).json({ error: 'Mã thẻ này đã được sử dụng.' });
  db.hub.giftRedeemed[code] = req.user.username;
  req.user.balance += amount;
  db.hub.txLogs.unshift({ id: 'TX-' + Date.now(), user: req.user.username, type: 'Thẻ quà tặng', detail: `Đổi mã ${code}`, delta: amount, time: nowVN() });
  saveDb(db); broadcastSync('hub');
  res.json({ amount, user: safeSelfUser(req.user) });
});

// ==================== ADMIN ONLY (SERVER-VERIFIED) ====================
app.get('/api/admin/overview', requireAdmin, (req, res) => {
  res.json({
    users: Object.values(db.users).map(safeSelfUser),
    products: db.products,
    orders: db.orders,
    coupons: db.coupons,
    reviews: db.reviews,
    balLogs: db.balLogs,
    siteSettings: db.siteSettings,
    clientsOnline: sseClients.size
  });
});

app.post('/api/admin/products', requireAdmin, (req, res) => {
  const b = req.body || {};
  const prod = {
    id: b.id || 'BF-' + Date.now().toString().slice(-4),
    title: String(b.title || '').trim(),
    category: String(b.category || 'VIP'),
    price: Math.max(0, Number(b.price || 0)),
    level: String(b.level || '2550 MAX'),
    beli: String(b.beli || '10M'),
    fruit: String(b.fruit || 'Mythical'),
    sword: String(b.sword || 'CDK'),
    race: String(b.race || 'V4'),
    image: String(b.image || ''),
    warranty: String(b.warranty || 'BH 7 ngày'),
    sold: false,
    demoUser: String(b.demoUser || 'user_' + Date.now()),
    demoPass: String(b.demoPass || 'ShopHai@123')
  };
  if (!prod.title) return res.status(400).json({ error: 'Thiếu tên sản phẩm.' });
  db.products.unshift(prod);
  saveDb(db); broadcastSync('products');
  res.json({ product: prod });
});

app.patch('/api/admin/products/:id', requireAdmin, (req, res) => {
  const p = db.products.find(x => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: 'Không tìm thấy sản phẩm.' });
  Object.assign(p, req.body);
  saveDb(db); broadcastSync('products');
  res.json({ product: p });
});

app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
  db.products = db.products.filter(x => x.id !== req.params.id);
  saveDb(db); broadcastSync('products');
  res.json({ ok: true });
});

app.patch('/api/admin/orders/:id', requireAdmin, (req, res) => {
  const o = db.orders.find(x => x.id === req.params.id);
  if (!o) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
  if (req.body.status) o.status = req.body.status;
  saveDb(db); broadcastSync('orders');
  res.json({ order: o });
});

app.patch('/api/admin/users/:username', requireAdmin, (req, res) => {
  const u = db.users[req.params.username];
  if (!u) return res.status(404).json({ error: 'Không tìm thấy thành viên.' });
  if (req.body.locked !== undefined) u.locked = Boolean(req.body.locked);
  if (req.body.role && ['member', 'vip', 'admin'].includes(req.body.role)) u.role = req.body.role;
  saveDb(db); broadcastSync('users');
  res.json({ user: safeSelfUser(u) });
});

app.post('/api/admin/balance', requireAdmin, (req, res) => {
  const { username, delta, reason } = req.body || {};
  const u = db.users[username];
  if (!u) return res.status(404).json({ error: 'Không tìm thấy thành viên.' });
  const d = Number(delta || 0);
  u.balance = Math.max(0, Number(u.balance || 0) + d);
  db.balLogs.unshift({ id: 'BL-' + Date.now(), admin: req.user.username, target: username, delta: d, reason: String(reason || 'Admin điều chỉnh'), time: nowVN() });
  saveDb(db); broadcastSync('users');
  res.json({ user: safeSelfUser(u) });
});

app.post('/api/admin/coupons', requireAdmin, (req, res) => {
  const code = String(req.body.code || '').trim().toUpperCase();
  const discountPct = Math.min(90, Math.max(1, Number(req.body.discountPct || req.body.percent || 10)));
  if (!code) return res.status(400).json({ error: 'Thiếu mã giảm giá.' });
  db.coupons = db.coupons.filter(c => c.code !== code);
  db.coupons.unshift({ code, discountPct, active: true, used: 0 });
  saveDb(db); broadcastSync('coupons');
  res.json({ coupons: db.coupons });
});

app.patch('/api/admin/coupons/:code', requireAdmin, (req, res) => {
  const c = db.coupons.find(x => x.code === req.params.code.toUpperCase());
  if (!c) return res.status(404).json({ error: 'Không tìm thấy mã.' });
  if (req.body.active !== undefined) c.active = Boolean(req.body.active);
  saveDb(db); broadcastSync('coupons');
  res.json({ coupon: c });
});

app.delete('/api/admin/coupons/:code', requireAdmin, (req, res) => {
  db.coupons = db.coupons.filter(c => c.code !== req.params.code.toUpperCase());
  saveDb(db); broadcastSync('coupons');
  res.json({ ok: true });
});

app.patch('/api/admin/reviews/:id', requireAdmin, (req, res) => {
  const r = db.reviews.find(x => x.id === req.params.id);
  if (!r) return res.status(404).json({ error: 'Không tìm thấy đánh giá.' });
  if (req.body.status) r.status = req.body.status;
  saveDb(db); broadcastSync('reviews');
  res.json({ review: r });
});

app.delete('/api/admin/reviews/:id', requireAdmin, (req, res) => {
  db.reviews = db.reviews.filter(x => x.id !== req.params.id);
  saveDb(db); broadcastSync('reviews');
  res.json({ ok: true });
});

app.patch('/api/admin/settings', requireAdmin, (req, res) => {
  const { uiTheme, season, announcement } = req.body || {};
  if (uiTheme) db.siteSettings.uiTheme = uiTheme;
  if (season) db.siteSettings.season = season;
  if (announcement !== undefined) db.siteSettings.announcement = String(announcement).slice(0, 200);
  saveDb(db);
  broadcastSync('settings', { siteSettings: db.siteSettings });
  res.json({ siteSettings: db.siteSettings });
});

// Real clean URL routes (multi-device shareable paths)
['/', '/shop', '/community', '/admins', '/profile', '/admin', '/hub', '/@:slug', '/u/:slug'].forEach(route => {
  app.get(route, (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
});

// SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Tạp Hóa Shop Hải Full-Stack đang chạy tại http://localhost:${PORT}`);
});
