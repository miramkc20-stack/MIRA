// ═══════════════════════════════════════════════════
//  js/ai.js — AI Story Telling via internal backend model
//  Requires: data.js
//
//  HOW TO USE INTERNAL AI:
//  1. Start backend on http://localhost:3003
//  2. Login to get token
//  3. Frontend calls /api/ai/analyze with Authorization
// ═══════════════════════════════════════════════════

const API_BASE_URL = 'http://localhost:3003';


/**
 * Set the AI input field text from a chip click
 * @param {string} q
 */
function setQ(q) {
  const input = document.getElementById('ai-input');
  if (input) input.value = q;
}

/**
 * Run AI analysis — triggered by "Analyser" button
 */
async function runAI() {
  const input   = document.getElementById('ai-input');
  const loading = document.getElementById('ai-loading');
  const output  = document.getElementById('story-output');

  const question = (input ? input.value : '').trim();
  if (!question) return;

  // Show loading
  if (loading) loading.style.display = 'flex';
  if (output)  output.style.display  = 'none';

  try {
    const answer = await callModelAPI(question);
    displayStoryResult(question, answer);
  } catch (err) {
    console.error('AI error:', err);
    displayStoryResult(question, 'Erreur lors de l\'analyse interne. Verifiez la session utilisateur et le backend.');
  } finally {
    if (loading) loading.style.display = 'none';
    if (output)  output.style.display  = 'block';
  }
}

/**
 * Call the backend internal AI API
 * @param {string} question
 * @returns {Promise<string>}
 */
async function callModelAPI(question) {
  const token = localStorage.getItem('hbk_token');
  if (!token) {
    throw new Error('Session absente. Veuillez vous connecter.');
  }
  const response = await fetch(`${API_BASE_URL}/api/ai/analyze`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ question })
  });

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.error?.message || 'API error');
  }

  const data = await response.json();
  return data.answer || 'Aucune réponse reçue.';
}

/**
 * Offline simulation — fallback helper
 * @param {string} question
 * @returns {Promise<string>}
 */
function simulateResponse(question) {
  return new Promise(resolve => {
    setTimeout(() => {
      resolve(
        `Analyse simulée pour : "${question}"\n\n` +
        `Le mode de production utilise un modele interne cote serveur, sans API externe.\n\n` +
        `En attendant, voici les faits clés : ` +
        `1 298 ruptures actives, 12 900 articles sous seuil critique, ` +
        `pic de sorties en septembre 2025 (581 824 unités). ` +
        `Action prioritaire : lancer les bons de commande pour les familles 889, 761, et 856.`
      );
    }, 1200);
  });
}

/**
 * Render the AI response into the story card
 * @param {string} question
 * @param {string} answer
 */
function displayStoryResult(question, answer) {
  const titleEl    = document.getElementById('story-title');
  const bodyEl     = document.getElementById('story-body');
  const insightsEl = document.getElementById('story-insights');

  if (titleEl) {
    const short = question.length > 45 ? question.substring(0, 45) + '…' : question;
    titleEl.textContent = 'Réponse IA — ' + short;
  }

  if (bodyEl) bodyEl.innerHTML = answer.replace(/\n/g, '<br>');

  // Auto-generate insight bullets from static data after each query
  if (insightsEl) {
    insightsEl.innerHTML = `
      <div class="insight neg"><div class="ins-dot"></div>
        <span>1 298 articles à quantité zéro — risque de blocage opérationnel immédiat.</span></div>
      <div class="insight neg"><div class="ins-dot"></div>
        <span>Septembre 2025 = pic de sorties (581 824 unités) — anticiper Q1 2026 maintenant.</span></div>
      <div class="insight neu"><div class="ins-dot"></div>
        <span>Catégorie 538 = 3 296 MDZ immobilisés — surveiller le taux de rotation.</span></div>
      <div class="insight pos"><div class="ins-dot"></div>
        <span>PR.EXPL.DIV.ENTR.PUITS = 1 068 MDZ consommés — confirmer les besoins 2026.</span></div>
    `;
  }
}
