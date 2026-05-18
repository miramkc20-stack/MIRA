// ═══════════════════════════════════════════════════
//  js/alerts.js — Alerts page rendering & filtering
//  Requires: data.js
// ═══════════════════════════════════════════════════

document.addEventListener('DOMContentLoaded', () => {
  renderAlerts('all');
});

/**
 * Render alert items into #alert-list
 * @param {string} filter - 'all' | 'rupture' | 'critique' | 'ancien'
 */
function renderAlerts(filter) {
  const list = document.getElementById('alert-list');
  if (!list) return;

  const filtered = filter === 'all'
    ? ALERT_ITEMS
    : ALERT_ITEMS.filter(a => a.type === filter);

  list.innerHTML = filtered.map(a => `
    <div class="alert-item" data-type="${a.type}">
      <div class="alert-icon ${a.iconClass}">${a.icon}</div>
      <div class="alert-content">
        <div class="alert-name">${a.code} — ${a.name}</div>
        <div class="alert-detail">
          Quantité : <strong>${a.qty}</strong> · Dernier inventaire : ${a.date}
        </div>
        <div class="alert-meta">
          <span class="badge ${a.badgeClass}">${a.badgeLabel}</span>
          <span class="alert-loc">${a.location}</span>
        </div>
      </div>
      ${a.canOrder
        ? `<button class="order-btn" onclick="commander('${a.code}', '${a.name.replace(/'/g, "\\'")}')">Commander ↗</button>`
        : ''}
    </div>
  `).join('');
}

/**
 * Filter alerts by type — called from HTML onclick
 * @param {string} type
 * @param {HTMLElement} btn
 */
function filterAlerts(type, btn) {
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderAlerts(type);
}

/**
 * Trigger a purchase order flow
 * @param {string} code
 * @param {string} description
 */
function commander(code, description) {
  const confirmed = confirm(
    `Bon de commande requis :\n\nCode        : ${code}\nDésignation : ${description}\nSite        : HBK\nMotif       : Rupture / Stock critique\n\nConfirmer la création du bon de commande ?`
  );
  if (confirmed) {
    alert(
      `Bon de commande initié pour ${code}.\n\n` +
      `Pour l'intégration ERP (SAP/Oracle), connectez cette action à votre API de création de BC ` +
      `dans js/alerts.js → fonction commander().`
    );
  }
}
