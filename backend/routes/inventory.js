/**
 * inventory.js — Inventory routes
 * In production: replace INV_DATA with DB queries (PostgreSQL/Oracle)
 */
const express = require('express');
const router  = express.Router();

const { INV_DATA } = require('../mockData');

function toItem([code, name, qty, date]) {
  return {
    code,
    name,
    qty,
    date,
    status: qty === 0 ? 'RUPTURE' : qty <= 3 ? 'CRITIQUE' : 'OK',
  };
}

// GET /api/inventory?search=&filter=all|zero|low|ok&page=1&limit=50
router.get('/', (req, res) => {
  const { search = '', filter = 'all', page = 1, limit = 50 } = req.query;
  const q = String(search).toLowerCase();
  const pageNum = Math.max(parseInt(page, 10) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);

  let data = INV_DATA;

  if (q) data = data.filter(([code, name]) => code.toLowerCase().includes(q) || name.toLowerCase().includes(q));

  if (filter === 'zero') data = data.filter(([, , qty]) => qty === 0);
  else if (filter === 'low') data = data.filter(([, , qty]) => qty >= 1 && qty <= 3);
  else if (filter === 'ok') data = data.filter(([, , qty]) => qty > 3);

  const total = data.length;
  const start = (pageNum - 1) * limitNum;
  const items = data.slice(start, start + limitNum).map(toItem);

  res.json({
    success: true,
    total,
    totalAll: 33718,
    page: pageNum,
    limit: limitNum,
    pages: Math.ceil(total / limitNum),
    data: items,
  });
});

// GET /api/inventory/:code
router.get('/:code', (req, res) => {
  const item = INV_DATA.find(([code]) => code === req.params.code);
  if (!item) return res.status(404).json({ error: `Article ${req.params.code} non trouvé.` });
  res.json({ success: true, data: toItem(item) });
});

module.exports = router;
