/**
 * dataLoader.js — Load real data from JSON files (parsed from Excel)
 * Falls back to mockData if JSON files don't exist.
 */

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');

function loadJSON(filename, fallback) {
  const filepath = path.join(DATA_DIR, filename);
  try {
    if (fs.existsSync(filepath)) {
      const raw = fs.readFileSync(filepath, 'utf8');
      return JSON.parse(raw);
    }
  } catch (err) {
    console.warn(`[DataLoader] Failed to load ${filename}:`, err.message);
  }
  return fallback;
}

const fullInventory = loadJSON('full_inventory.json', null);
const stockMovements = loadJSON('stock_movements.json', null);
const stockEntryDates = loadJSON('stock_entry_dates.json', null);

const hasRealData = !!fullInventory;

function computeKPIs(inventory, movements) {
  if (!inventory || !inventory.length) return null;

  const totalArticles = inventory.length;
  const ruptures = inventory.filter(i => i.qty === 0).length;
  const critical = inventory.filter(i => i.qty > 0 && i.qty <= 3).length;
  const okStock = inventory.filter(i => i.qty > 3).length;

  let totalValue = 0;
  if (movements && movements.length) {
    totalValue = movements.reduce((sum, m) => sum + (m.stockValue || 0), 0);
  }

  const oldThresholdDate = new Date();
  oldThresholdDate.setFullYear(oldThresholdDate.getFullYear() - 5);
  const oldStock = inventory.filter(i => {
    if (!i.date) return false;
    try { return new Date(i.date) < oldThresholdDate; } catch { return false; }
  }).length;

  return {
    inventoryValueMDZ: Math.round(totalValue / 1000000),
    totalArticles,
    movements2025: movements ? movements.length : 0,
    ruptures,
    critical,
    okStock,
    oldStock,
    lastUpdated: new Date().toISOString(),
  };
}

function computeMonthlyMovements(movements) {
  if (!movements || !movements.length) return null;

  const monthlyValues = new Array(12).fill(0);
  const monthlyCounts = new Array(12).fill(0);
  for (const m of movements) {
    if (!m.date) continue;
    try {
      const month = parseInt(m.date.substring(5, 7), 10) - 1;
      if (month >= 0 && month < 12) {
        monthlyValues[month] += m.stockValue || 0;
        monthlyCounts[month] += 1;
      }
    } catch {}
  }
  return { values: monthlyValues, counts: monthlyCounts };
}

function computeCategories(inventory, movements) {
  if (!movements || !movements.length) return null;

  const catValues = {};
  for (const m of movements) {
    const cat = m.category;
    if (!cat) continue;
    const key = `Cat.${cat}`;
    catValues[key] = (catValues[key] || 0) + (m.stockValue || 0);
  }

  const colors = ['#E87722', '#378ADD', '#1D9E75', '#D85A30', '#888780', '#7F77DD', '#E24B4A', '#5DADE2', '#AF7AC5', '#F39C12'];
  return Object.entries(catValues)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 10)
    .map(([code, value], i) => ({
      code,
      value: Math.round(value / 1000) / 1000,
      color: colors[i % colors.length],
      articleCount: inventory.filter(item => item.category === code).length,
    }));
}

function computeDepartments(movements) {
  if (!movements || !movements.length) return null;

  const deptValues = {};
  for (const m of movements) {
    const dept = m.departmentName;
    if (!dept) continue;
    deptValues[dept] = (deptValues[dept] || 0) + (m.stockValue || 0);
  }

  const maxVal = Math.max(...Object.values(deptValues));
  const colors = ['#E87722', '#378ADD', '#1D9E75', '#D85A30', '#888780'];
  return Object.entries(deptValues)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 10)
    .map(([name, value], i) => ({
      name,
      value: Math.round(value / 1000) / 1000,
      pct: maxVal > 0 ? Math.round((value / maxVal) * 1000) / 10 : 0,
      color: colors[i % colors.length],
    }));
}

function computeAlerts(inventory) {
  if (!inventory || !inventory.length) return null;

  const alerts = [];
  let id = 1;

  for (const item of inventory) {
    if (item.qty === 0) {
      alerts.push({
        id: id++,
        type: 'rupture',
        code: item.code,
        name: item.name,
        qty: 0,
        date: item.date,
        category: item.category,
        location: `${item.category} · Rupture de stock`,
        canOrder: true,
      });
    } else if (item.qty > 0 && item.qty <= 3) {
      alerts.push({
        id: id++,
        type: 'critique',
        code: item.code,
        name: item.name,
        qty: item.qty,
        date: item.date,
        category: item.category,
        location: `${item.category} · Stock critique`,
        canOrder: true,
      });
    }
  }

  if (inventory.length > 0) {
    const oldThreshold = new Date();
    oldThreshold.setFullYear(oldThreshold.getFullYear() - 10);
    for (const item of inventory) {
      if (item.qty > 3) {
        try {
          if (new Date(item.date) < oldThreshold) {
            alerts.push({
              id: id++,
              type: 'ancien',
              code: item.code,
              name: item.name,
              qty: item.qty,
              date: item.date,
              category: item.category,
              location: `${item.category} · Ancien stock`,
              canOrder: false,
            });
          }
        } catch {}
      }
    }
  }

  return alerts;
}

const realKPIs = computeKPIs(fullInventory, stockMovements);
const realMonthly = computeMonthlyMovements(stockMovements);
const realCategories = computeCategories(fullInventory, stockMovements);
const realDepartments = computeDepartments(stockMovements);
const realAlerts = computeAlerts(fullInventory);

module.exports = {
  hasRealData,
  fullInventory,
  stockMovements,
  stockEntryDates,
  realKPIs,
  realMonthly,
  realCategories,
  realDepartments,
  realAlerts,
};
