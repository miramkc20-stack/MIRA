// ═══════════════════════════════════════════════════
//  js/app.js — Main controller: navigation, routing
//  Requires: data.js, inventory.js, alerts.js
// ═══════════════════════════════════════════════════

const PAGE_META = {
  dashboard:  {
    title: 'Dashboard — Stock HBK',
    sub:   'Données réelles · 31 354 articles · Inventaire 2025'
  },
  analytics:  {
    title: 'Analyse IA — Story Telling',
    sub:   'Posez vos questions sur les données stock HBK'
  },
  alerts:     {
    title: 'Alertes — Ruptures & Stock Critique',
    sub:   '1 298 ruptures · 12 900 articles sous seuil · Action requise'
  },
  inventory:  {
    title: 'Inventaire complet HBK',
    sub:   '33 718 lignes · Recherche et filtres'
  }
};

/**
 * Navigate to a page
 * @param {string} id - page id (dashboard | analytics | alerts | inventory)
 * @param {HTMLElement} navEl - clicked nav item element
 */
function showPage(id, navEl) {
  // Hide all pages and deactivate nav items
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  // Activate selected page and nav
  const page = document.getElementById('page-' + id);
  if (page) page.classList.add('active');
  if (navEl) navEl.classList.add('active');

  // Update topbar
  const meta = PAGE_META[id];
  if (meta) {
    document.getElementById('page-title').textContent = meta.title;
    document.getElementById('page-sub').textContent   = meta.sub;
  }

  // Lazy-load inventory table on first visit
  if (id === 'inventory') {
    buildTable('', 'all');
  }
}

/**
 * Open Power BI connection instructions
 */
function openPBI() {
  alert(
    'Pour intégrer votre rapport Power BI :\n\n' +
    '1. Publiez votre rapport sur app.powerbi.com\n' +
    '2. Ouvrez le rapport → Fichier → Intégrer le rapport → Site web ou portail\n' +
    '3. Copiez l\'URL src de l\'iframe fournie\n' +
    '4. Dans index.html, remplacez le bloc .pbi-frame par :\n\n' +
    '   <iframe\n' +
    '     src="COLLER_VOTRE_URL_ICI"\n' +
    '     class="pbi-iframe"\n' +
    '     allowfullscreen>\n' +
    '   </iframe>'
  );
}

// ── On page load ──
document.addEventListener('DOMContentLoaded', () => {
  // Update alert badge count from data
  const badge = document.getElementById('alert-badge-count');
  if (badge) badge.textContent = KPI.ruptures.toLocaleString('fr-FR');

  // Render initial alert list
  renderAlerts('all');
});
