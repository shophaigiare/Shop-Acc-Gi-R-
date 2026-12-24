'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

function generateSalt(len = 16) {
  return crypto.randomBytes(len).toString('hex');
}

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), String(salt), 64).toString('hex');
}

function verifyPassword(password, salt, expectedHex) {
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(String(expectedHex || ''), 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function nowVN() {
  return new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
}

function makeDefaultDb() {
  const adminSalt = generateSalt(16);
  const adminPass = process.env.ADMIN_PASSWORD || '1';
  const demoSalt = generateSalt(16);

  return {
    siteSettings: {
      uiTheme: 'cyber',
      season: 'winter',
      announcement: 'Chào mừng đến Tạp Hóa Shop Hải — Đồng bộ trực tuyến đa thiết bị!'
    },
    users: {
      admin: {
        username: 'admin',
        slug: 'admin',
        email: 'admin@taphoashophai.vn',
        salt: adminSalt,
        passwordHash: hashPassword(adminPass, adminSalt),
        balance: 250089000,
        role: 'admin',
        locked: false,
        bio: 'Quản trị viên chính thức Tạp Hóa Shop Hải',
        avatarMode: '3d',
        avatar: '',
        avatar3d: { style: 'pirate', skin: '#f1c27d', hairStyle: 'spiky', hairColor: '#f59e0b', eyes: 'dragon', outfitColor: '#7f1d1d', accentColor: '#fbbf24', accessory: 'crown', aura: true, auraColor: '#fbbf24', autoRotate: true },
        profileFrame: 'vipgold',
        coverPreset: 'phoenix',
        coverImage: '',
        vipEffect: 'gold_aura',
        joinedAt: 'Quản trị viên gốc',
        orders: [],
        logs: [{ id: 'SYS-01', time: nowVN(), type: 'security', title: 'Khởi tạo máy chủ', detail: 'Tài khoản quản trị sẵn sàng trên database thật', status: 'success' }]
      },
      minhhoang99: {
        username: 'minhhoang99',
        slug: 'minhhoang99',
        email: 'minhhoang@gmail.com',
        salt: demoSalt,
        passwordHash: hashPassword('123456', demoSalt),
        balance: 150000,
        role: 'vip',
        locked: false,
        bio: 'Sea 3 Max Level • Săn Kitsune 24/7',
        avatarMode: '3d',
        avatar: '',
        avatar3d: { style: 'cyber', skin: '#e8beac', hairStyle: 'side', hairColor: '#38bdf8', eyes: 'visor', outfitColor: '#0f172a', accentColor: '#06b6d4', accessory: 'katana', aura: true, auraColor: '#38bdf8', autoRotate: true },
        profileFrame: 'neon',
        coverPreset: 'cosmic',
        coverImage: '',
        vipEffect: 'meteor',
        joinedAt: '12/12/2026',
        orders: [],
        logs: []
      }
    },
    products: [
      { id: 'BF-001', title: 'Acc Kitsune Vĩnh Viễn + CDK + Soul Guitar', category: 'VIP', price: 450000, level: '2550 MAX', beli: '18M', fruit: 'Kitsune', warranty: 'BH 30 ngày login đầu', sold: false, demoUser: 'kitsune_vip01', demoPass: 'ShopHai@991' },
      { id: 'BF-002', title: 'Acc Leopard + Godhuman + Haki Cầu Vồng', category: 'VIP', price: 290000, level: '2550 MAX', beli: '12M', fruit: 'Leopard', warranty: 'BH 15 ngày', sold: false, demoUser: 'leopard_pro02', demoPass: 'ShopHai@204' },
      { id: 'BF-003', title: 'Acc Dough V2 Full Awaken + Race V4', category: 'V4', price: 320000, level: '2550 MAX', beli: '15M', fruit: 'Dough V2', warranty: 'BH 30 ngày', sold: false, demoUser: 'dough_v4_03', demoPass: 'ShopHai@308' },
      { id: 'BF-004', title: 'Acc Dragon Tộc Cá V4 Full Gear', category: 'V4', price: 380000, level: '2550 MAX', beli: '22M', fruit: 'Dragon', warranty: 'BH 30 ngày', sold: false, demoUser: 'dragon_shark04', demoPass: 'ShopHai@412' },
      { id: 'BF-005', title: 'Acc Random Sea 3 Max Level Giá Rẻ', category: 'Giá rẻ', price: 89000, level: '2550 MAX', beli: '5M', fruit: 'Random Mythical', warranty: 'BH login đầu', sold: false, demoUser: 'sea3_rand05', demoPass: 'ShopHai@515' },
      { id: 'BF-006', title: 'Acc Buddha Awaken Farm Siêu Tốc', category: 'Giá rẻ', price: 119000, level: '2100+', beli: '7M', fruit: 'Buddha V2', warranty: 'BH 7 ngày', sold: false, demoUser: 'buddha_farm06', demoPass: 'ShopHai@619' }
    ],
    orders: [
      { id: 'DH-1001', username: 'minhhoang99', productId: 'BF-002', title: 'Acc Leopard + Godhuman', price: 290000, status: 'completed', time: 'Hôm qua' },
      { id: 'DH-1002', username: 'tuananh_bf', productId: 'BF-004', title: 'Acc Dragon Tộc Cá V4', price: 380000, status: 'pending', time: 'Hôm nay' }
    ],
    coupons: [
      { code: 'SHOPHAI10', discountPct: 10, active: true, used: 0 },
      { code: 'VIP20', discountPct: 20, active: true, used: 0 }
    ],
    reviews: [
      { id: 'RV-1', author: 'minhhoang99', stars: 5, content: 'Mua acc Kitsune về login đúng như mô tả, hỗ trợ rất nhanh!', status: 'approved', time: 'Hôm qua' },
      { id: 'RV-2', author: 'quocbao_vn', stars: 5, content: 'Giao dịch trung gian qua admin Đặng Hồng cực kỳ yên tâm.', status: 'approved', time: '2 ngày trước' }
    ],
    posts: [
      { id: 'PT-1', author: 'admin', text: 'Chào mừng anh em đến cộng đồng Tạp Hóa Shop Hải! Mọi giao dịch nên check đúng Zalo GDV chính chủ nhé.', likes: 18, time: 'Hôm nay', comments: [] }
    ],
    balLogs: [
      { id: 'BL-001', admin: 'admin', target: 'admin', delta: 250089000, reason: 'Khởi tạo số dư hệ thống Admin', time: nowVN() }
    ],
    hub: {
      socialFeed: [
        { id: 'SC-1', user: 'admin', tag: 'Thông báo', text: 'Hệ thống đa thiết bị đã hoạt động — mọi chỉnh sửa đều đồng bộ tức thì!', likes: 12, time: nowVN() }
      ],
      clans: [
        { id: 'CL-1', name: 'Hải Tặc Shop Hải', leader: 'admin', members: ['admin', 'minhhoang99'], points: 1250 }
      ],
      warranties: [],
      preorders: [],
      waitlist: [],
      giftCatalog: { TANTHU20K: 20000, HAI50K: 50000, HAI100K: 100000 },
      giftRedeemed: {},
      txLogs: []
    },
    sessions: {}
  };
}

function loadDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    const fresh = makeDefaultDb();
    saveDb(fresh);
    return fresh;
  }
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch (err) {
    console.error('Lỗi đọc db.json, tạo bản sao lưu và khởi tạo lại:', err.message);
    fs.copyFileSync(DB_FILE, DB_FILE + '.bak-' + Date.now());
    const fresh = makeDefaultDb();
    saveDb(fresh);
    return fresh;
  }
}

function saveDb(db) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}

module.exports = {
  loadDb,
  saveDb,
  generateSalt,
  hashPassword,
  verifyPassword,
  nowVN
};
