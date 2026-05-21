# AGENTS.md

## Cursor Cloud specific instructions

### Project overview

Sonatrach HBK Stock Management v2.0 — a web application for industrial inventory management. Two-tier architecture:
- **Backend**: Node.js + Express API on port 3001 (see `backend/server.js`)
- **Frontend**: Static HTML/CSS/JS pages served by the Express backend via `express.static`

No external services are required. PostgreSQL is defined in `db.js` but fully commented out; all data persists in JSON files under `backend/data/`. The optional Python ML component (`backend/ml/`) falls back gracefully to a rule-based engine if Python is unavailable.

### Running the backend (dev mode)

```bash
cd backend
cp .env.example .env   # only needed on first run
npm run dev             # uses nodemon for auto-reload
```

Server starts on `http://localhost:3001`. The frontend is served at the same origin (root redirects to `/html/Sonatrach_Home.html`).

### Test accounts

See `README.md` for credentials. Admin: `admin@sonatrach.dz` / `hbk2025`.

### Lint / test

No ESLint or automated test suite is configured. `npm test` is a placeholder that prints a readiness message. Validate changes by starting the dev server and hitting API endpoints (e.g. `GET /api/health`).

### Gotchas

- The `.env` file must exist before the server starts (copy from `.env.example`). Without it the server still works but uses fallback defaults.
- `npm start` and `npm run dev` both bind to port 3001 by default — do not run both simultaneously.
- Session tokens are in-memory only; restarting the server invalidates all active sessions.
- The `backend/data/orders.json` and `backend/data/users.json` files are modified at runtime. Avoid committing runtime changes to these files.
