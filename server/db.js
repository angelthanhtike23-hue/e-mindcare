const mysql = require('mysql2/promise');
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '.env') });

function sslOptions(flag) {
  if (process.env.DB_SSL_CA) {
    return {
      minVersion: 'TLSv1.2',
      ca: fs.readFileSync(process.env.DB_SSL_CA),
      rejectUnauthorized: true
    };
  }
  const enabled = String(flag || process.env.DB_SSL || '').toLowerCase();
  if (
    ['1', 'true', 'required', 'require', 'verify_identity', 'verify-ca', 'verify-full'].includes(
      enabled
    )
  ) {
    return { minVersion: 'TLSv1.2', rejectUnauthorized: false };
  }
  return undefined;
}

function parseDbUrl(value) {
  const u = new URL(value);
  const sslFlag =
    u.searchParams.get('ssl') || u.searchParams.get('ssl-mode') || u.searchParams.get('sslmode');
  return {
    host: u.hostname,
    port: u.port ? Number(u.port) : 3306,
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname ? u.pathname.replace(/^\//, '') : undefined,
    ssl: sslOptions(sslFlag)
  };
}

const dbUrl = process.env.DATABASE_URL || process.env.MYSQL_URL;

let connection = null;
if (dbUrl) {
  try {
    connection = parseDbUrl(dbUrl);
  } catch (err) {
    console.error('Invalid DATABASE_URL, falling back to DB_* variables:', err.message);
  }
}

if (!connection) {
  connection = {
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'emindcare_db',
    ssl: sslOptions()
  };
}

console.log(`Database target: ${connection.user}@${connection.host}:${connection.port}/${connection.database || ''}`);

const pool = mysql.createPool({
  ...connection,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  connectTimeout: 10000,
  enableKeepAlive: true,
  dateStrings: true
});

module.exports = pool;
