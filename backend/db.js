/**
 * db.js — Database connection (PostgreSQL via pg)
 * 
 * Install: npm install pg
 * 
 * Schema (run in PostgreSQL):
 * 
 * CREATE TABLE articles (
 *   id        SERIAL PRIMARY KEY,
 *   code      VARCHAR(20) UNIQUE NOT NULL,
 *   name      TEXT NOT NULL,
 *   qty       INTEGER DEFAULT 0,
 *   last_move DATE,
 *   category  VARCHAR(10),
 *   site      VARCHAR(10) DEFAULT 'HBK',
 *   created_at TIMESTAMPTZ DEFAULT NOW(),
 *   updated_at TIMESTAMPTZ DEFAULT NOW()
 * );
 * 
 * CREATE TABLE orders (
 *   id         SERIAL PRIMARY KEY,
 *   order_ref  VARCHAR(30) UNIQUE NOT NULL,
 *   article_code VARCHAR(20) REFERENCES articles(code),
 *   quantity   INTEGER NOT NULL,
 *   motif      TEXT,
 *   status     VARCHAR(20) DEFAULT 'INITIÉ',
 *   created_by VARCHAR(100),
 *   created_at TIMESTAMPTZ DEFAULT NOW()
 * );
 */

// const { Pool } = require('pg');
// 
// const pool = new Pool({
//   host:     process.env.DB_HOST     || 'localhost',
//   port:     parseInt(process.env.DB_PORT) || 5432,
//   database: process.env.DB_NAME     || 'sonatrach_hbk',
//   user:     process.env.DB_USER     || 'hbk_user',
//   password: process.env.DB_PASSWORD || '',
//   ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
//   max: 10,
//   idleTimeoutMillis: 30000,
//   connectionTimeoutMillis: 2000,
// });
// 
// pool.on('connect', () => console.log('[DB] PostgreSQL connected'));
// pool.on('error', (err) => console.error('[DB ERROR]', err));
// 
// module.exports = pool;

// Placeholder until DB is configured
module.exports = null;
