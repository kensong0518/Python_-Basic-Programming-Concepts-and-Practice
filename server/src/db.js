import mysql from 'mysql2/promise';
import fs from 'fs';

let pool = null;

export function getPool() {
  if (pool) return pool;

  const ssl = {};
  // TiDB Cloud 強制要求 TLS。若有提供 CA 檔就用它；否則用 Node 內建信任的 CA
  // （TiDB Cloud 的憑證多由公開 CA 簽發，通常不需自行指定 CA 也能驗證成功）。
  if (process.env.TIDB_CA_PATH) {
    ssl.ca = fs.readFileSync(process.env.TIDB_CA_PATH);
  }
  ssl.minVersion = 'TLSv1.2';

  pool = mysql.createPool({
    host: process.env.TIDB_HOST,
    port: Number(process.env.TIDB_PORT || 4000),
    user: process.env.TIDB_USER,
    password: process.env.TIDB_PASSWORD,
    database: process.env.TIDB_DATABASE || 'quizapp',
    ssl,
    waitForConnections: true,
    connectionLimit: 10,
    maxIdle: 5,
    idleTimeout: 60000,
    enableKeepAlive: true,
  });

  return pool;
}
