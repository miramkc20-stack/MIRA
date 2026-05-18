// ═══════════════════════════════════════════════════
//  js/inventory.js — Inventory table with search & filter
//  Requires: data.js
// ═══════════════════════════════════════════════════

/**
 * Returns badge label, CSS class, and text color for a given quantity
 * @param {number} qty
 * @returns {[string, string, string]}
 */
function getStatusBadge(qty) {
  if (qty === 0)       return ['RUPTURE',  'red',   '#A32D2D'];
  if (qty <= 3)        return ['CRITIQUE', 'amber', '#854F0B'];
  return                      ['OK',       'green', '#3B6D11'];
}

/**
 * Build and render the inventory table
 * @param {string} search  - text search (code or name)
 * @param {string} filter  - 'all' | 'zero' | 'low' | 'ok'
 */
function buildTable(search, filter) {
  const q = (search || '').toLowerCase();

  const filtered = INV_DATA.filter(([code, name, qty]) => {
    const matchSearch = !q || code.toLowerCase().includes(q) || name.toLowerCase().includes(q);
    const matchFilter =
      filter === 'all'  ||
      (filter === 'zero' && qty === 0)           ||
      (filter === 'low'  && qty >= 1 && qty <= 3) ||
      (filter === 'ok'   && qty > 3);
    return matchSearch && matchFilter;
  });

  const tbody = document.getElementById('inv-tbody');
  if (!tbody) return;

  tbody.innerHTML = filtered.slice(0, 50).map(([code, name, qty, date]) => {
    const [label, cls, color] = getStatusBadge(qty);
    return `
      <tr>
        <td style="font-family:monospace;font-size:10px;color:#666;">${code}</td>
        <td style="max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"
            title="${name}">${name}</td>
        <td style="text-align:center;font-weight:bold;color:${color};">${qty}</td>
        <td><span class="badge ${cls}">${label}</span></td>
        <td style="color:#888;">${date}</td>
      </tr>`;
  }).join('');

  const info = document.getElementById('tbl-info');
  if (info) {
    info.textContent =
      `Affichage de ${Math.min(50, filtered.length)} articles ` +
      `sur ${filtered.length} filtrés ` +
      `(33 718 articles au total dans le stock HBK)`;
  }
}

/**
 * Called by search input and select — reads current values
 */
function filterTable() {
  buildTable(
    document.getElementById('tbl-search').value,
    document.getElementById('tbl-filter').value
  );
}
