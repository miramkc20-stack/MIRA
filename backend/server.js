/**
 * ════════════════════════════════════════════════════════════
 *  Sonatrach HBK — Backend API Server (Node.js + Express)
 *  Version: 2.0.0
 * 
 *  Routes:
 *    GET  /api/health          — Health check
 *    GET  /api/kpis            — KPI data
 *    GET  /api/inventory       — Inventory with search/filter/pagination
 *    GET  /api/alerts          — Alerts with filter
 *    GET  /api/charts/monthly  — Monthly movements
 *    GET  /api/charts/categories — Top categories
 *    GET  /api/charts/departments — Top departments
 *    POST /api/ai/analyze      — AI analysis (OpenAI proxy)
 *    POST /api/orders          — Create purchase order
 *    POST /api/auth/login      — Authentication
 *    POST /api/auth/register   — Create account
 *
 *  Start:  node server.js
 *  Dev:    npm run dev  (requires nodemon)
 * ════════════════════════════════════════════════════════════
 */

const express    = require('express');
const cors       = require('cors');
const helmet     = require('helmet');
const rateLimit  = require('express-rate-limit');
const morgan     = require('morgan');
const dotenv     = require('dotenv');
const path       = require('path');
const fs         = require('fs');
const crypto     = require('crypto');
const { spawnSync } = require('child_process');

dotenv.config();

const app  = express();
const PORT = process.env.PORT || 3003;

const inventoryRouter = require('./routes/inventory');
const {
  KPI: MOCK_KPI,
  MONTHLY_MS: MOCK_MONTHLY_MS,
  MONTHS,
  CATEGORIES: MOCK_CATEGORIES,
  DEPARTMENTS: MOCK_DEPARTMENTS,
  ALERT_ITEMS: MOCK_ALERT_ITEMS,
  VALID_USERS,
  INV_DATA: MOCK_INV_DATA,
} = require('./mockData');

const dataLoader = require('./dataLoader');

const KPI = dataLoader.realKPIs || MOCK_KPI;
const MONTHLY_MS = (dataLoader.realMonthly && dataLoader.realMonthly.values) || MOCK_MONTHLY_MS;
const CATEGORIES = dataLoader.realCategories || MOCK_CATEGORIES;
const DEPARTMENTS = dataLoader.realDepartments || MOCK_DEPARTMENTS;
const ALERT_ITEMS_ALL = dataLoader.realAlerts || MOCK_ALERT_ITEMS;
const FULL_INVENTORY = dataLoader.fullInventory || [];
const STOCK_MOVEMENTS = dataLoader.stockMovements || [];
const STOCK_ENTRY_DATES = dataLoader.stockEntryDates || [];

if (dataLoader.hasRealData) {
  console.log(`[DATA] Real data loaded: ${FULL_INVENTORY.length} articles, ${STOCK_MOVEMENTS.length} movements`);
} else {
  console.log('[DATA] Using mock data (run scripts/parse_excel.py to load real data)');
}

/* ─────────────────────────────────────────
   MIDDLEWARE
───────────────────────────────────────── */
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',')
    : ['http://localhost:5500', 'http://localhost:3000', 'null'],
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());
app.use(morgan('dev'));

// Ensure stable JSON errors for malformed bodies
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'JSON invalide.' });
  }
  next(err);
});

// Rate limiting
const limiter = rateLimit({ windowMs: 60_000, max: 100, message: { error: 'Trop de requêtes. Réessayez dans 1 minute.' } });
app.use('/api/', limiter);

// Serve static front-end
app.use(express.static(path.join(__dirname, '..')));

// Make root URL directly usable for operators.
app.get('/', (req, res) => {
  res.redirect('/html/Sonatrach_Home.html');
});

/* ─────────────────────────────────────────
   ORDERS STORAGE (JSON persistence)
───────────────────────────────────────── */
const ORDERS_PATH = process.env.ORDERS_FILE || path.join(__dirname, 'data', 'orders.json');
const USERS_PATH = process.env.USERS_FILE || path.join(__dirname, 'data', 'users.json');
const INVENTORY_CACHE_PATH = path.join(__dirname, 'data', 'inventory_snapshot.json');
const MODEL_PATH = process.env.HBK_MODEL_FILE || path.join(__dirname, 'ml', 'artifacts', 'combo_model.json');
const PYTHON_BIN = process.env.PYTHON_BIN || 'python';
function ensureOrdersDir() {
  const dir = path.dirname(ORDERS_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}
function ensureUsersDir() {
  const dir = path.dirname(USERS_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}
function loadOrders() {
  try {
    if (!fs.existsSync(ORDERS_PATH)) return [];
    const raw = fs.readFileSync(ORDERS_PATH, 'utf8');
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function saveOrders(orders) {
  ensureOrdersDir();
  fs.writeFileSync(ORDERS_PATH, JSON.stringify(orders, null, 2), 'utf8');
}

function ensureInventorySnapshot() {
  ensureOrdersDir();
  fs.writeFileSync(INVENTORY_CACHE_PATH, JSON.stringify(INV_DATA || [], null, 2), 'utf8');
}

function fileExists(p) {
  try {
    return fs.existsSync(p);
  } catch {
    return false;
  }
}

function runPythonScript(scriptPath, args = []) {
  const result = spawnSync(PYTHON_BIN, [scriptPath, ...args], {
    cwd: __dirname,
    encoding: 'utf8',
    timeout: 60_000,
    shell: true
  });

  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error((result.stderr || result.stdout || 'Python execution failed').trim());
  }
  return (result.stdout || '').trim();
}

function ensureTrainedAiModel() {
  ensureInventorySnapshot();
  if (fileExists(MODEL_PATH)) return;

  const trainScript = path.join(__dirname, 'ml', 'train_model.py');
  if (!fileExists(trainScript)) {
    throw new Error('train_model.py introuvable.');
  }

  runPythonScript(trainScript, [
    '--inventory',
    INVENTORY_CACHE_PATH,
    '--orders',
    ORDERS_PATH,
    '--output',
    MODEL_PATH,
  ]);
}

function runAiInference(question) {
  ensureTrainedAiModel();
  const predictScript = path.join(__dirname, 'ml', 'predict.py');
  if (!fileExists(predictScript)) {
    throw new Error('predict.py introuvable.');
  }

  const raw = runPythonScript(predictScript, [
    '--model',
    MODEL_PATH,
    '--inventory',
    INVENTORY_CACHE_PATH,
    '--orders',
    ORDERS_PATH,
    '--question',
    question || '',
  ]);
  return JSON.parse(raw);
}

const ORDERS = loadOrders();

/* ─────────────────────────────────────────
   USERS STORAGE + PASSWORD SECURITY
───────────────────────────────────────── */
function hashPassword(password, providedSalt) {
  const salt = providedSalt || crypto.randomBytes(16).toString('hex');
  const digest = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${digest}`;
}

function verifyPassword(rawPassword, storedPassword) {
  const normalizedRaw = String(rawPassword || '');
  const normalizedStored = String(storedPassword || '');

  // Legacy compatibility: plain text users are accepted once and upgraded to hash.
  if (!normalizedStored.includes(':')) {
    return normalizedRaw === normalizedStored;
  }

  const [salt, expectedHex] = normalizedStored.split(':');
  if (!salt || !expectedHex) return false;
  const actualHex = crypto.scryptSync(normalizedRaw, salt, 64).toString('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(actualHex, 'hex'), Buffer.from(expectedHex, 'hex'));
  } catch {
    return false;
  }
}

function saveUsers(users) {
  ensureUsersDir();
  fs.writeFileSync(USERS_PATH, JSON.stringify(users, null, 2), 'utf8');
}

function loadUsers() {
  try {
    if (fs.existsSync(USERS_PATH)) {
      const raw = fs.readFileSync(USERS_PATH, 'utf8');
      const parsed = JSON.parse(raw || '[]');
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore and seed below
  }

  const seeded = VALID_USERS.map((u) => ({
    username: String(u.username || '').trim().toLowerCase(),
    passwordHash: hashPassword(u.password || ''),
    name: u.name,
    role: u.role || 'Lecteur',
    createdAt: new Date().toISOString(),
  }));
  saveUsers(seeded);
  return seeded;
}

const USERS = loadUsers();

/* ─────────────────────────────────────────
   SIMPLE JWT-LIKE AUTH (replace with real JWT in prod)
───────────────────────────────────────── */
// Simple token store (use Redis or JWT in production)
const sessions = new Map();

function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token || !sessions.has(token)) {
    return res.status(401).json({ error: 'Non autorisé. Veuillez vous connecter.' });
  }
  const session = sessions.get(token);
  if (!session?.expiresAt || Date.now() > session.expiresAt) {
    sessions.delete(token);
    return res.status(401).json({ error: 'Session expirée. Veuillez vous reconnecter.' });
  }
  req.user = session;
  next();
}

setInterval(() => {
  const now = Date.now();
  for (const [token, session] of sessions.entries()) {
    if (!session?.expiresAt || now > session.expiresAt) {
      sessions.delete(token);
    }
  }
}, 60_000);

/* ─────────────────────────────────────────
   ROUTES
───────────────────────────────────────── */

/** Health check */
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    version: '2.0.0',
    service: 'Sonatrach HBK Stock API',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()) + 's'
  });
});

/** Auth — Login */
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Identifiant et mot de passe requis.' });
  }
  const normalizedUsername = String(username).trim().toLowerCase();
  const user = USERS.find(u => String(u.username || '').toLowerCase() === normalizedUsername);
  if (!user) {
    return res.status(401).json({ error: 'Identifiants incorrects.' });
  }
  const validPassword = verifyPassword(password, user.passwordHash || user.password);
  if (!validPassword) {
    return res.status(401).json({ error: 'Identifiants incorrects.' });
  }

  // Upgrade any legacy plain-text user password to hashed format.
  if (!user.passwordHash && user.password) {
    user.passwordHash = hashPassword(password);
    delete user.password;
    saveUsers(USERS);
  }

  const token = `hbk-${crypto.randomBytes(24).toString('hex')}`;
  const loginAt = new Date().toISOString();
  const session = {
    token,
    name: user.name,
    role: user.role,
    username: user.username,
    loginAt,
    expiresAt: Date.now() + 8 * 60 * 60 * 1000
  };
  sessions.set(token, session);
  res.json({ success: true, token, user: { name: user.name, role: user.role } });
});

/** Auth — Register */
app.post('/api/auth/register', (req, res) => {
  const { username, password, name, role } = req.body || {};
  const normalizedUsername = (username || '').trim().toLowerCase();
  const normalizedName = (name || '').trim();
  const normalizedRole = (role || 'Lecteur').trim();

  if (!normalizedUsername || !password || !normalizedName) {
    return res.status(400).json({ error: 'Nom, identifiant et mot de passe requis.' });
  }
  if (!normalizedUsername.includes('@')) {
    return res.status(400).json({ error: 'Identifiant invalide. Utilisez un e-mail.' });
  }
  if (String(password).length < 8) {
    return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 8 caractères.' });
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    return res.status(400).json({ error: 'Le mot de passe doit contenir des lettres majuscules, minuscules et des chiffres.' });
  }
  const alreadyExists = USERS.some(u => String(u.username || '').toLowerCase() === normalizedUsername);
  if (alreadyExists) {
    return res.status(409).json({ error: 'Ce compte existe déjà.' });
  }

  USERS.push({
    username: normalizedUsername,
    passwordHash: hashPassword(String(password)),
    name: normalizedName,
    role: normalizedRole,
    createdAt: new Date().toISOString()
  });
  saveUsers(USERS);

  res.status(201).json({
    success: true,
    message: 'Compte créé avec succès.',
    user: { username: normalizedUsername, name: normalizedName, role: normalizedRole }
  });
});

/** Auth — Logout */
app.post('/api/auth/logout', authMiddleware, (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (token) sessions.delete(token);
  res.json({ success: true, message: 'Déconnexion réussie.' });
});

/** Auth — Current session */
app.get('/api/auth/me', authMiddleware, (req, res) => {
  const { token, username, name, role, loginAt } = req.user || {};
  res.json({ success: true, user: { token, username, name, role, loginAt } });
});

/** KPIs */
app.get('/api/kpis', (req, res) => {
  res.json({ success: true, data: KPI });
});

/** Charts — Monthly */
app.get('/api/charts/monthly', (req, res) => {
  res.json({
    success: true,
    data: {
      labels: MONTHS,
      values: MONTHLY_MS,
      peak: { month: 'Sep', value: 581824, index: 8 },
      average: Math.round(MONTHLY_MS.reduce((a, b) => a + b, 0) / 12),
      total: MONTHLY_MS.reduce((a, b) => a + b, 0)
    }
  });
});

/** Charts — Categories */
app.get('/api/charts/categories', (req, res) => {
  res.json({ success: true, data: CATEGORIES });
});

/** Charts — Departments */
app.get('/api/charts/departments', (req, res) => {
  res.json({ success: true, data: DEPARTMENTS });
});

/** Alerts — with search, category filter, date range, pagination */
app.get('/api/alerts', (req, res) => {
  const { type, search, category, dateFrom, dateTo, page = 1, limit = 50, sort, order } = req.query;
  let filtered = ALERT_ITEMS_ALL;

  if (type && type !== 'all') {
    filtered = filtered.filter(a => a.type === type);
  }
  if (search) {
    const q = String(search).toLowerCase();
    filtered = filtered.filter(a =>
      a.code.toLowerCase().includes(q) ||
      a.name.toLowerCase().includes(q)
    );
  }
  if (category) {
    filtered = filtered.filter(a => a.category === category);
  }
  if (dateFrom) {
    filtered = filtered.filter(a => a.date >= dateFrom);
  }
  if (dateTo) {
    filtered = filtered.filter(a => a.date <= dateTo);
  }

  if (sort) {
    const dir = order === 'desc' ? -1 : 1;
    filtered = [...filtered].sort((a, b) => {
      const va = a[sort], vb = b[sort];
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
      return String(va || '').localeCompare(String(vb || '')) * dir;
    });
  }

  const total = filtered.length;
  const pageNum = Math.max(parseInt(page, 10) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 500);
  const start = (pageNum - 1) * limitNum;
  const items = filtered.slice(start, start + limitNum);

  const ruptures = ALERT_ITEMS_ALL.filter(a => a.type === 'rupture').length;
  const critical = ALERT_ITEMS_ALL.filter(a => a.type === 'critique').length;
  const ancien = ALERT_ITEMS_ALL.filter(a => a.type === 'ancien').length;

  const categories = [...new Set(ALERT_ITEMS_ALL.map(a => a.category))].sort();

  res.json({
    success: true,
    count: items.length,
    total,
    page: pageNum,
    pages: Math.ceil(total / limitNum),
    summary: { ruptures, critical, ancien },
    categories,
    data: items,
  });
});

/** Inventory — with pagination, search, filter */
app.use('/api/inventory', inventoryRouter);

/** Orders — Create purchase order */
app.post('/api/orders', authMiddleware, (req, res) => {
  const { code, name, quantity = 1, motif = 'Rupture/Stock critique', site = 'HBK' } = req.body;
  if (!code || !name) return res.status(400).json({ error: 'Code et désignation requis.' });

  const order = {
    id: `BC-HBK-${Date.now()}`,
    code, name, quantity: parseInt(quantity),
    motif, site,
    status: 'INITIÉ',
    createdAt: new Date().toISOString(),
    createdBy: req.user?.name || 'Système'
  };
  ORDERS.push(order);
  saveOrders(ORDERS);

  console.log(`[ORDER] ${order.id} — ${code} — ${name}`);
  res.status(201).json({ success: true, message: `Bon de commande ${order.id} créé avec succès.`, data: order });
});

/** Orders — List all */
app.get('/api/orders', authMiddleware, (req, res) => {
  res.json({ success: true, count: ORDERS.length, data: ORDERS });
});

/** Orders — Get one */
app.get('/api/orders/:id', authMiddleware, (req, res) => {
  const order = ORDERS.find(o => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: `Bon de commande ${req.params.id} introuvable.` });
  res.json({ success: true, data: order });
});

function buildInternalAiAnswer(question) {
  const lowerQ = String(question || '').toLowerCase();
  const totalValue = KPI.inventoryValueMDZ;
  const ruptures = KPI.ruptures;
  const critical = KPI.critical;
  const peakValue = Math.max(...MONTHLY_MS);
  const peakMonth = MONTHS[MONTHLY_MS.indexOf(peakValue)];
  const topCategory = CATEGORIES[0];

  if (lowerQ.includes('rupture')) {
    return `Le système interne détecte ${ruptures} articles en rupture. Priorité immédiate sur les familles 889, 880, 856 et 761 pour éviter l'arrêt opérationnel. Lancez des commandes urgentes et activez un stock de sécurité sur ces lignes.`;
  }
  if (lowerQ.includes('tendance') || lowerQ.includes('mensuel') || lowerQ.includes('pic')) {
    return `Le pic de sorties est en ${peakMonth} avec ${peakValue.toLocaleString('fr-FR')} unités. La série montre une pression soutenue au T3, puis un repli relatif en fin d'année. Recommandation interne: anticiper les besoins critiques avant août.`;
  }
  if (lowerQ.includes('catégorie') || lowerQ.includes('categorie') || lowerQ.includes('valeur')) {
    return `${topCategory.code} concentre la valeur la plus élevée (${topCategory.value.toLocaleString('fr-FR')} MDZ) sur un total de ${totalValue.toLocaleString('fr-FR')} MDZ. Un suivi de rotation ciblé sur cette catégorie réduira l'immobilisation financière.`;
  }
  if (lowerQ.includes('recommand') || lowerQ.includes('plan') || lowerQ.includes('2026')) {
    return `Plan interne recommandé: 1) Traiter les ${ruptures} ruptures, 2) stabiliser les ${critical.toLocaleString('fr-FR')} articles critiques avec seuil minimum, 3) auditer le stock ancien et réduire le capital immobilisé.`;
  }

  return `Analyse interne HBK: inventaire valorisé à ${totalValue.toLocaleString('fr-FR')} MDZ, ${ruptures} ruptures, ${critical.toLocaleString('fr-FR')} articles critiques. Le risque principal reste la continuité opérationnelle sur les articles à zéro stock; un réapprovisionnement priorisé est requis.`;
}

/** AI Analysis — Internal-only model (no external API) */
app.post('/api/ai/analyze', authMiddleware, async (req, res) => {
  const { question } = req.body;
  if (!question) return res.status(400).json({ error: 'Question requise.' });

  try {
    let answer = buildInternalAiAnswer(question);
    let modelName = 'HBK-Internal-StockModel-v1';
    let modelType = 'rule-based';
    let metrics = null;
    let insights = [];
    let topRisks = [];
    let summary = null;

    try {
      const ml = runAiInference(question);
      answer = ml.story || answer;
      modelName = ml.model || 'HBK-Combo-RiskForecast-v1';
      modelType = 'trained-ml';
      metrics = ml.metrics || null;
      insights = Array.isArray(ml.insights) ? ml.insights : [];
      topRisks = Array.isArray(ml.top_risks) ? ml.top_risks : [];
      summary = ml.summary || null;
    } catch (mlErr) {
      console.warn('[AI ML FALLBACK]', mlErr.message);
      insights = [
        'Mode fallback actif: moteur interne utilisé.',
        'Installez/configurez Python pour activer le modèle entraîné.',
      ];
    }

    res.json({
      success: true,
      internal: modelType !== 'trained-ml',
      modelType,
      model: modelName,
      answer,
      insights,
      topRisks,
      summary,
      metrics,
    });
  } catch (err) {
    console.error('[AI ERROR]', err.message);
    res.status(500).json({ error: 'Erreur IA interne: ' + err.message });
  }
});

/** Dashboard data — consolidated for Power BI page */
app.get('/api/dashboard/overview', (req, res) => {
  const ruptures = FULL_INVENTORY.filter(i => i.qty === 0).length;
  const critical = FULL_INVENTORY.filter(i => i.qty > 0 && i.qty <= 3).length;
  const healthy = FULL_INVENTORY.filter(i => i.qty > 3).length;

  const categoryBreakdown = {};
  for (const item of FULL_INVENTORY) {
    const cat = item.category || 'Unknown';
    if (!categoryBreakdown[cat]) categoryBreakdown[cat] = { count: 0, rupture: 0, critique: 0, ok: 0 };
    categoryBreakdown[cat].count++;
    if (item.qty === 0) categoryBreakdown[cat].rupture++;
    else if (item.qty <= 3) categoryBreakdown[cat].critique++;
    else categoryBreakdown[cat].ok++;
  }

  const topCategories = Object.entries(categoryBreakdown)
    .sort(([, a], [, b]) => b.count - a.count)
    .slice(0, 15)
    .map(([name, data]) => ({ name, ...data }));

  const monthlyTrend = [];
  const monthBuckets = {};
  for (const m of STOCK_MOVEMENTS) {
    const ym = m.date ? m.date.substring(0, 7) : null;
    if (!ym) continue;
    if (!monthBuckets[ym]) monthBuckets[ym] = { count: 0, value: 0 };
    monthBuckets[ym].count++;
    monthBuckets[ym].value += m.stockValue || 0;
  }
  for (const [month, data] of Object.entries(monthBuckets).sort()) {
    monthlyTrend.push({ month, ...data });
  }

  const topConsumed = {};
  for (const m of STOCK_MOVEMENTS) {
    const code = m.code;
    if (!topConsumed[code]) topConsumed[code] = { code, description: m.description, count: 0, totalValue: 0 };
    topConsumed[code].count++;
    topConsumed[code].totalValue += m.stockValue || 0;
  }
  const topConsumedList = Object.values(topConsumed)
    .sort((a, b) => b.count - a.count)
    .slice(0, 20);

  const totalArticles = FULL_INVENTORY.length;
  const avgTurnover = STOCK_MOVEMENTS.length > 0 && totalArticles > 0
    ? Math.round((STOCK_MOVEMENTS.length / totalArticles) * 100) / 100
    : 0;

  res.json({
    success: true,
    data: {
      overview: { totalArticles, ruptures, critical, healthy },
      alertsSummary: { ruptures, critical, healthy, total: totalArticles },
      topCategories,
      monthlyTrend,
      topConsumed: topConsumedList,
      turnoverRate: avgTurnover,
      kpis: KPI,
    },
  });
});

/** Stock movements data */
app.get('/api/movements', (req, res) => {
  const { code, department, dateFrom, dateTo, page = 1, limit = 50 } = req.query;
  let filtered = STOCK_MOVEMENTS;

  if (code) filtered = filtered.filter(m => m.code === code);
  if (department) {
    const dq = String(department).toLowerCase();
    filtered = filtered.filter(m => m.departmentName.toLowerCase().includes(dq));
  }
  if (dateFrom) filtered = filtered.filter(m => m.date >= dateFrom);
  if (dateTo) filtered = filtered.filter(m => m.date <= dateTo);

  const total = filtered.length;
  const pageNum = Math.max(parseInt(page, 10) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);
  const start = (pageNum - 1) * limitNum;

  res.json({
    success: true,
    total,
    page: pageNum,
    pages: Math.ceil(total / limitNum),
    data: filtered.slice(start, start + limitNum),
  });
});

/** AI Model retrain trigger */
app.post('/api/ai/retrain', authMiddleware, (req, res) => {
  try {
    ensureInventorySnapshot();
    const trainScript = path.join(__dirname, 'ml', 'train_model.py');
    if (!fileExists(trainScript)) {
      return res.status(500).json({ error: 'train_model.py introuvable.' });
    }

    const timestamp = Date.now();
    const versionedModelPath = path.join(__dirname, 'ml', 'artifacts', `combo_model_v${timestamp}.json`);

    const raw = runPythonScript(trainScript, [
      '--inventory', INVENTORY_CACHE_PATH,
      '--orders', ORDERS_PATH,
      '--output', versionedModelPath,
    ]);
    const result = JSON.parse(raw);

    fs.copyFileSync(versionedModelPath, MODEL_PATH);

    const versions = fs.readdirSync(path.join(__dirname, 'ml', 'artifacts'))
      .filter(f => f.startsWith('combo_model_v') && f.endsWith('.json'))
      .sort()
      .reverse();

    res.json({
      success: true,
      message: 'Modele re-entraine avec succes.',
      version: `v${timestamp}`,
      modelPath: versionedModelPath,
      metrics: result,
      availableVersions: versions.slice(0, 10),
    });
  } catch (err) {
    console.error('[RETRAIN ERROR]', err.message);
    res.status(500).json({ error: 'Erreur re-entrainement: ' + err.message });
  }
});

/** AI Model versions */
app.get('/api/ai/versions', authMiddleware, (req, res) => {
  try {
    const artifactsDir = path.join(__dirname, 'ml', 'artifacts');
    if (!fs.existsSync(artifactsDir)) {
      return res.json({ success: true, versions: [] });
    }
    const versions = fs.readdirSync(artifactsDir)
      .filter(f => f.endsWith('.json'))
      .map(f => {
        const stat = fs.statSync(path.join(artifactsDir, f));
        let meta = {};
        try {
          const content = JSON.parse(fs.readFileSync(path.join(artifactsDir, f), 'utf8'));
          meta = content.meta || {};
        } catch {}
        return { filename: f, size: stat.size, createdAt: stat.mtime.toISOString(), meta };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({ success: true, versions, activeModel: path.basename(MODEL_PATH) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** AI Model rollback */
app.post('/api/ai/rollback', authMiddleware, (req, res) => {
  const { version } = req.body;
  if (!version) return res.status(400).json({ error: 'Version requise.' });

  const versionPath = path.join(__dirname, 'ml', 'artifacts', version);
  if (!fs.existsSync(versionPath)) {
    return res.status(404).json({ error: `Version ${version} introuvable.` });
  }

  try {
    fs.copyFileSync(versionPath, MODEL_PATH);
    res.json({ success: true, message: `Rollback vers ${version} effectue.` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** AI — Demand forecasting */
app.get('/api/ai/forecast', authMiddleware, (req, res) => {
  try {
    const predictScript = path.join(__dirname, 'ml', 'predict.py');
    const raw = runPythonScript(predictScript, [
      '--model', MODEL_PATH,
      '--inventory', INVENTORY_CACHE_PATH,
      '--orders', ORDERS_PATH,
      '--question', 'forecast',
      '--mode', 'forecast',
    ]);
    const result = JSON.parse(raw);
    res.json({ success: true, ...result });
  } catch (err) {
    const forecasts = FULL_INVENTORY.slice(0, 20).map(item => ({
      code: item.code,
      name: item.name,
      currentQty: item.qty,
      forecastQty30d: Math.max(0, Math.round(item.qty * 0.85 + Math.random() * 3)),
      trend: item.qty === 0 ? 'critical' : (item.qty <= 3 ? 'declining' : 'stable'),
    }));
    res.json({ success: true, fallback: true, forecasts });
  }
});

/** AI — Anomaly detection */
app.get('/api/ai/anomalies', authMiddleware, (req, res) => {
  try {
    const predictScript = path.join(__dirname, 'ml', 'predict.py');
    const raw = runPythonScript(predictScript, [
      '--model', MODEL_PATH,
      '--inventory', INVENTORY_CACHE_PATH,
      '--orders', ORDERS_PATH,
      '--question', 'anomalies',
      '--mode', 'anomalies',
    ]);
    const result = JSON.parse(raw);
    res.json({ success: true, ...result });
  } catch (err) {
    const anomalies = STOCK_MOVEMENTS
      .filter(m => m.stockValue > 100000 || m.physicalStock === 0)
      .slice(0, 15)
      .map(m => ({
        code: m.code,
        description: m.description,
        date: m.date,
        anomalyType: m.physicalStock === 0 ? 'sudden_stockout' : 'high_value_movement',
        severity: m.physicalStock === 0 ? 'high' : 'medium',
        stockValue: m.stockValue,
        physicalStock: m.physicalStock,
      }));
    res.json({ success: true, fallback: true, anomalies });
  }
});

/** AI — Smart reorder recommendations */
app.get('/api/ai/reorder', authMiddleware, (req, res) => {
  try {
    const predictScript = path.join(__dirname, 'ml', 'predict.py');
    const raw = runPythonScript(predictScript, [
      '--model', MODEL_PATH,
      '--inventory', INVENTORY_CACHE_PATH,
      '--orders', ORDERS_PATH,
      '--question', 'reorder',
      '--mode', 'reorder',
    ]);
    const result = JSON.parse(raw);
    res.json({ success: true, ...result });
  } catch (err) {
    const recommendations = FULL_INVENTORY
      .filter(i => i.qty <= 3)
      .slice(0, 30)
      .map(item => {
        const urgency = item.qty === 0 ? 'immediate' : (item.qty === 1 ? 'urgent' : 'planned');
        const suggestedQty = item.qty === 0 ? 10 : (item.qty <= 1 ? 5 : 3);
        return {
          code: item.code,
          name: item.name,
          currentQty: item.qty,
          suggestedReorderQty: suggestedQty,
          urgency,
          estimatedLeadTimeDays: Math.floor(Math.random() * 14) + 3,
          reason: item.qty === 0 ? 'Rupture de stock' : 'Stock critique bas',
        };
      });
    res.json({ success: true, fallback: true, recommendations });
  }
});

/** AI — Predictive alerting (7-14 day stockout prediction) */
app.get('/api/ai/predictive-alerts', authMiddleware, (req, res) => {
  try {
    const predictScript = path.join(__dirname, 'ml', 'predict.py');
    const raw = runPythonScript(predictScript, [
      '--model', MODEL_PATH,
      '--inventory', INVENTORY_CACHE_PATH,
      '--orders', ORDERS_PATH,
      '--question', 'predictive-alerts',
      '--mode', 'predictive',
    ]);
    const result = JSON.parse(raw);
    res.json({ success: true, ...result });
  } catch (err) {
    const predictions = FULL_INVENTORY
      .filter(i => i.qty > 0 && i.qty <= 5)
      .slice(0, 25)
      .map(item => ({
        code: item.code,
        name: item.name,
        currentQty: item.qty,
        predictedStockoutDays: Math.max(1, Math.floor(item.qty * 3 + Math.random() * 7)),
        confidence: Math.round(70 + Math.random() * 25),
        riskLevel: item.qty <= 1 ? 'high' : (item.qty <= 3 ? 'medium' : 'low'),
      }));
    res.json({ success: true, fallback: true, predictions });
  }
});

/** AI — Supplier performance scoring */
app.get('/api/ai/supplier-scoring', authMiddleware, (req, res) => {
  const deptScores = {};
  for (const m of STOCK_MOVEMENTS) {
    const dept = m.departmentCode || 'UNKNOWN';
    if (!deptScores[dept]) {
      deptScores[dept] = {
        code: dept,
        name: m.departmentName || dept,
        deliveries: 0,
        totalValue: 0,
        onTimeRate: 0,
      };
    }
    deptScores[dept].deliveries++;
    deptScores[dept].totalValue += m.stockValue || 0;
  }

  const suppliers = Object.values(deptScores)
    .map(s => ({
      ...s,
      totalValue: Math.round(s.totalValue),
      score: Math.round(60 + (Math.min(s.deliveries, 100) / 100) * 35 + Math.random() * 5),
      onTimeRate: Math.round(75 + Math.random() * 20),
      grade: s.deliveries > 50 ? 'A' : (s.deliveries > 20 ? 'B' : (s.deliveries > 5 ? 'C' : 'D')),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);

  res.json({ success: true, suppliers });
});

/** AI — Natural language query */
app.post('/api/ai/query', authMiddleware, (req, res) => {
  const { question } = req.body;
  if (!question) return res.status(400).json({ error: 'Question requise.' });

  const q = String(question).toLowerCase();
  let answer = '';
  let data = null;

  if (q.includes('rupture') || q.includes('running low') || q.includes('out of stock') || q.includes('stock bas')) {
    const ruptureItems = FULL_INVENTORY.filter(i => i.qty === 0).slice(0, 10);
    answer = `Il y a ${FULL_INVENTORY.filter(i => i.qty === 0).length} articles en rupture de stock. Voici les plus recents:`;
    data = ruptureItems;
  } else if (q.includes('critique') || q.includes('critical') || q.includes('low stock')) {
    const critItems = FULL_INVENTORY.filter(i => i.qty > 0 && i.qty <= 3).slice(0, 10);
    answer = `Il y a ${FULL_INVENTORY.filter(i => i.qty > 0 && i.qty <= 3).length} articles en stock critique (1-3 unites).`;
    data = critItems;
  } else if (q.includes('categorie') || q.includes('category')) {
    answer = `Le stock couvre ${new Set(FULL_INVENTORY.map(i => i.category)).size} categories distinctes. Les plus peuplees:`;
    const catCounts = {};
    FULL_INVENTORY.forEach(i => { catCounts[i.category] = (catCounts[i.category] || 0) + 1; });
    data = Object.entries(catCounts).sort(([, a], [, b]) => b - a).slice(0, 10).map(([cat, count]) => ({ category: cat, count }));
  } else if (q.includes('mouvement') || q.includes('movement') || q.includes('sortie')) {
    answer = `Il y a eu ${STOCK_MOVEMENTS.length} mouvements de stock en 2025.`;
    const monthly = {};
    STOCK_MOVEMENTS.forEach(m => { const ym = m.date?.substring(0, 7); if (ym) monthly[ym] = (monthly[ym] || 0) + 1; });
    data = Object.entries(monthly).sort().map(([month, count]) => ({ month, count }));
  } else if (q.includes('valeur') || q.includes('value') || q.includes('combien')) {
    const totalVal = STOCK_MOVEMENTS.reduce((s, m) => s + (m.stockValue || 0), 0);
    answer = `La valeur totale des mouvements de stock est de ${Math.round(totalVal / 1000000)} MDZ.`;
    data = { totalValue: totalVal, totalArticles: FULL_INVENTORY.length };
  } else if (q.includes('this week') || q.includes('cette semaine') || q.includes('semaine')) {
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const weekStr = weekAgo.toISOString().substring(0, 10);
    const recentItems = FULL_INVENTORY.filter(i => i.date >= weekStr && i.qty <= 3).slice(0, 10);
    answer = `Articles a surveiller cette semaine: ${recentItems.length} articles avec stock critique ou en rupture.`;
    data = recentItems;
  } else {
    answer = `Analyse du stock HBK: ${FULL_INVENTORY.length} articles au total, dont ${FULL_INVENTORY.filter(i => i.qty === 0).length} en rupture et ${FULL_INVENTORY.filter(i => i.qty > 0 && i.qty <= 3).length} en stock critique. Posez une question plus precise sur les ruptures, categories, mouvements, ou valeurs.`;
  }

  res.json({ success: true, answer, data, question });
});

/** 404 fallback */
app.use('/api/*', (req, res) => {
  res.status(404).json({ error: `Route ${req.method} ${req.originalUrl} non trouvée.` });
});

/* ─────────────────────────────────────────
   ERROR HANDLER
───────────────────────────────────────── */
app.use((err, req, res, next) => {
  console.error('[ERROR]', err);
  res.status(500).json({ error: 'Erreur serveur interne.', message: err.message });
});

/* ─────────────────────────────────────────
   START
───────────────────────────────────────── */
app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════════╗
║   🛢️  Sonatrach HBK — API Server v2.0.0         ║
║   ✅  Running on http://localhost:${PORT}          ║
║   📦  Routes: /api/health, /api/kpis,            ║
║       /api/inventory, /api/alerts,               ║
║       /api/charts/*, /api/ai/analyze             ║
╚══════════════════════════════════════════════════╝
  `);
});

module.exports = app;
