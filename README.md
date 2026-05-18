# 🛢️ Sonatrach HBK — Stock Management v2.0

Application web de gestion de stock HBK avec design **luxury** (dark navy + orange) et backend Node.js.

---

## Structure du projet

```
sonatrach-hbk/
├── Sonatrach_HBK.html     ← Dashboard principal (redesign luxury v2)
├── Sonatrach_Home.html    ← Page d'accueil
├── Sonatrach_Login.html   ← Page de connexion
│
└── backend/
    ├── server.js          ← API Express (Node.js)
    ├── package.json       ← Dépendances
    ├── .env.example       ← Template variables d'environnement
    ├── db.js              ← Config PostgreSQL (prête à brancher)
    └── routes/
        └── inventory.js   ← Route inventaire (structure future DB)
```

---

## 🚀 Lancer le frontend

### Option 1 — Live Server (VS Code)
1. Installer l'extension **Live Server**
2. Clic droit sur `Sonatrach_HBK.html` → **Open with Live Server**
3. Accès sur `http://localhost:5500`

### Option 2 — Directement
Double-clic sur `Sonatrach_HBK.html`

---

## ⚙️ Lancer le backend

```bash
cd backend

# 1. Installer les dépendances
npm install

# 2. Configurer les variables d'environnement
cp .env.example .env
# Éditez .env : adaptez PORT/ALLOWED_ORIGINS si nécessaire

# 3. Démarrer le serveur
npm start           # Production
npm run dev         # Développement (avec auto-reload via nodemon)
```

Le serveur démarre sur **http://localhost:3001**

---

## 📡 API Routes

| Méthode | Route | Description |
|---|---|---|
| GET | `/api/health` | Santé du serveur |
| POST | `/api/auth/login` | Connexion utilisateur |
| POST | `/api/auth/logout` | Déconnexion |
| GET | `/api/auth/me` | Session courante (Bearer token requis) |
| GET | `/api/kpis` | Indicateurs clés |
| GET | `/api/inventory` | Inventaire (search, filter, pagination) |
| GET | `/api/inventory/:code` | Article par code |
| GET | `/api/alerts?type=rupture` | Alertes filtrées |
| GET | `/api/charts/monthly` | Données graphique mensuel |
| GET | `/api/charts/categories` | Top catégories |
| GET | `/api/charts/departments` | Top départements |
| POST | `/api/ai/analyze` | Analyse IA interne (token requis) |
| POST | `/api/orders` | Créer un bon de commande (Bearer token requis) |
| GET | `/api/orders` | Lister les bons de commande (Bearer token requis) |

### Exemple — Inventaire avec filtres
```
GET /api/inventory?search=joint&filter=zero&page=1&limit=50
```

### Exemple — Analyse IA
```json
POST /api/ai/analyze
{ "question": "Quelles sont les ruptures les plus critiques?" }
```

### Exemple — Bon de commande
```json
POST /api/orders
{ "code": "889A962015", "name": "JOINT ISOLANT A SOUDER", "quantity": 5, "motif": "Rupture" }
```

---

## 🔐 Utilisateurs de test

| Email | Mot de passe | Rôle |
|---|---|---|
| `admin@sonatrach.dz` | `hbk2025` | Administrateur |
| `mansouri@sonatrach.dz` | `stock2025` | Responsable Stock |
| `demo@sonatrach.dz` | `demo` | Lecteur |

---

## 🤖 IA interne (sécurité Sonatrach)

- Le projet utilise un modèle d'analyse **interne côté backend** (aucun appel à OpenAI/Claude/ChatGPT).
- L'endpoint `/api/ai/analyze` nécessite un token de session (`Authorization: Bearer ...`).
- Les comptes créés sont persistés localement et les mots de passe sont stockés sous forme hachée.
- Mode avancé: un **modèle IA entraîné localement** (classification risque rupture + prévision demande) est utilisé automatiquement si Python est disponible.

### IA entraînée locale (Combo Model)

Le backend peut entraîner et utiliser un modèle ML local sur vos données de stock/commandes:

- `backend/ml/train_model.py` (entraînement)
- `backend/ml/predict.py` (inférence + storytelling opérationnel)
- Artifact généré: `backend/ml/artifacts/combo_model.json`

Variables utiles:

- `PYTHON_BIN` (défaut: `python`)
- `HBK_MODEL_FILE` (chemin du modèle entraîné)

Si Python n'est pas disponible, le backend bascule automatiquement vers le moteur IA interne (fallback).

---

## 🗃️ Base de données PostgreSQL (production)

Le fichier `backend/db.js` contient :
- Le schéma SQL complet (tables `articles` et `orders`)
- La configuration du pool de connexion
- Instructions pour brancher votre instance PostgreSQL/Oracle

---

## 🎨 Design v2 — Luxury Dark

Le nouveau dashboard `Sonatrach_HBK.html` adopte le même langage visuel que la Home et Login :

| Élément | Style |
|---|---|
| Fond | `#050D1A` navy profond |
| Cartes | Glass morphism avec `rgba(255,255,255,0.04)` |
| Accent | Gradient `#E87722 → #F59A3B` |
| Typographie | Montserrat + Bebas Neue (KPI values) |
| Curseur | Custom cursor animé |
| Particules | Canvas WebGL network particles |
| Animations | `fadeIn`, hover glow, pulse live dot |

---

*Sonatrach HBK — Gestion de Stock 2025 · v2.0*
