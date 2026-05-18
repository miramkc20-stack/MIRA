/**
 * inventory.js — Inventory routes with real data, pagination, sorting, filtering
 */
const express = require('express');
const router  = express.Router();

const dataLoader = require('../dataLoader');
const { INV_DATA: MOCK_INV_DATA } = require('../mockData');

const FULL_INVENTORY = dataLoader.fullInventory || [];
const hasRealData = dataLoader.hasRealData;

function toItem(item) {
  if (Array.isArray(item)) {
    const [code, name, qty, date] = item;
    return {
      code,
      name,
      qty,
      date,
      category: `Cat.${String(code).substring(0, 3)}`,
      status: qty === 0 ? 'RUPTURE' : qty <= 3 ? 'CRITIQUE' : 'OK',
    };
  }
  return {
    code: item.code,
    name: item.name,
    qty: item.qty,
    date: item.date,
    category: item.category || `Cat.${String(item.code).substring(0, 3)}`,
    status: item.qty === 0 ? 'RUPTURE' : item.qty <= 3 ? 'CRITIQUE' : 'OK',
  };
}

// GET /api/inventory?search=&filter=all|zero|low|ok&category=&dateFrom=&dateTo=&page=1&limit=50&sort=code&order=asc
router.get('/', (req, res) => {
  const { search = '', filter = 'all', category, dateFrom, dateTo, page = 1, limit = 50, sort, order } = req.query;
  const q = String(search).toLowerCase();
  const pageNum = Math.max(parseInt(page, 10) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 500);

  let data = hasRealData ? FULL_INVENTORY : MOCK_INV_DATA;

  let items;
  if (hasRealData) {
    items = data.map(toItem);
  } else {
    items = data.map(toItem);
  }

  if (q) {
    items = items.filter(item =>
      item.code.toLowerCase().includes(q) ||
      item.name.toLowerCase().includes(q)
    );
  }

  if (filter === 'zero') items = items.filter(i => i.qty === 0);
  else if (filter === 'low') items = items.filter(i => i.qty >= 1 && i.qty <= 3);
  else if (filter === 'ok') items = items.filter(i => i.qty > 3);

  if (category) {
    items = items.filter(i => i.category === category);
  }
  if (dateFrom) {
    items = items.filter(i => i.date >= dateFrom);
  }
  if (dateTo) {
    items = items.filter(i => i.date <= dateTo);
  }

  if (sort) {
    const dir = order === 'desc' ? -1 : 1;
    items.sort((a, b) => {
      const va = a[sort], vb = b[sort];
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
      return String(va || '').localeCompare(String(vb || '')) * dir;
    });
  }

  const total = items.length;
  const start = (pageNum - 1) * limitNum;
  const pageItems = items.slice(start, start + limitNum);

  const categories = [...new Set(items.map(i => i.category))].sort();

  res.json({
    success: true,
    total,
    totalAll: hasRealData ? FULL_INVENTORY.length : 33718,
    page: pageNum,
    limit: limitNum,
    pages: Math.ceil(total / limitNum),
    categories,
    data: pageItems,
  });
});

// GET /api/inventory/:code
router.get('/:code', (req, res) => {
  const source = hasRealData ? FULL_INVENTORY : MOCK_INV_DATA;
  let item;
  if (hasRealData) {
    item = source.find(i => i.code === req.params.code);
  } else {
    item = source.find(([code]) => code === req.params.code);
  }
  if (!item) return res.status(404).json({ error: `Article ${req.params.code} non trouvé.` });
  res.json({ success: true, data: toItem(item) });
});

module.exports = router;
