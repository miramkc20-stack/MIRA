// ═══════════════════════════════════════════════════
//  js/charts.js — Chart.js initialisation
//  Requires: Chart.js CDN + data.js
// ═══════════════════════════════════════════════════

document.addEventListener('DOMContentLoaded', () => {

  const GRID_COLOR  = 'rgba(0,0,0,0.05)';
  const TICK_COLOR  = '#888';
  const TICK_FONT   = { size: 10 };

  // ── 1. Dashboard — Monthly MS Line Chart ──
  new Chart(document.getElementById('lineChart'), {
    type: 'line',
    data: {
      labels: MONTHS,
      datasets: [{
        label: 'Sorties MS',
        data: MONTHLY_MS,
        borderColor: '#E87722',
        backgroundColor: 'rgba(232,119,34,0.08)',
        tension: 0.4,
        pointRadius: 4,
        pointBackgroundColor: '#E87722',
        borderWidth: 2,
        fill: true
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: {
          grid: { color: GRID_COLOR },
          ticks: { color: TICK_COLOR, font: TICK_FONT }
        },
        y: {
          grid: { color: GRID_COLOR },
          ticks: {
            color: TICK_COLOR,
            font: TICK_FONT,
            callback: v => (v / 1000).toFixed(0) + 'K'
          }
        }
      }
    }
  });

  // ── 2. Dashboard — Category Bar Chart ──
  new Chart(document.getElementById('catChart'), {
    type: 'bar',
    data: {
      labels: CATEGORIES.map(c => c.code),
      datasets: [{
        data: CATEGORIES.map(c => c.value),
        backgroundColor: CATEGORIES.map(c => c.color),
        borderRadius: 5,
        borderWidth: 0
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: TICK_COLOR, font: TICK_FONT }
        },
        y: {
          grid: { color: GRID_COLOR },
          ticks: {
            color: TICK_COLOR,
            font: TICK_FONT,
            callback: v => v + 'M'
          }
        }
      }
    }
  });

  // ── 3. Analytics — Monthly MS Bar Chart ──
  const maxMS = Math.max(...MONTHLY_MS);
  new Chart(document.getElementById('aiBarChart'), {
    type: 'bar',
    data: {
      labels: MONTHS,
      datasets: [{
        data: MONTHLY_MS,
        // Highlight the peak month in red
        backgroundColor: MONTHLY_MS.map(v => v === maxMS ? '#E24B4A' : '#E87722'),
        borderRadius: 4,
        borderWidth: 0
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: TICK_COLOR, font: TICK_FONT }
        },
        y: {
          grid: { color: GRID_COLOR },
          ticks: {
            color: TICK_COLOR,
            font: TICK_FONT,
            callback: v => (v / 1000).toFixed(0) + 'K'
          }
        }
      }
    }
  });

  // ── 4. Department bars (HTML, not Chart.js) ──
  const container = document.getElementById('dept-bars');
  if (container) {
    container.innerHTML = DEPARTMENTS.map(d => `
      <div class="dept-row">
        <div class="dept-label" title="${d.name}">${d.name.substring(0, 32)}${d.name.length > 32 ? '…' : ''}</div>
        <div class="dept-bar-wrap">
          <div class="dept-bar" style="width:${d.pct}%;background:${d.color};"></div>
        </div>
        <div class="dept-val">${d.value.toLocaleString('fr-FR')} M</div>
      </div>
    `).join('');
  }

});
