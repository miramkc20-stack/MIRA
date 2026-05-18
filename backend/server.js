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
  KPI,
  MONTHLY_MS,
  MONTHS,
  CATEGORIES,
  DEPARTMENTS,
  ALERT_ITEMS,
  VALID_USERS,
} = require('./mockData');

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

/** Alerts */
app.get('/api/alerts', (req, res) => {
  const { type } = req.query;
  const filtered = type && type !== 'all'
    ? ALERT_ITEMS.filter(a => a.type === type)
    : ALERT_ITEMS;
  res.json({
    success: true,
    count: filtered.length,
    summary: { ruptures: 1298, critical: 12900, ancien: 4200 },
    data: filtered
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
