import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';

import { attachUser } from './auth.js';
import { runMigrations } from './db.js';
import authRoutes from './routes/auth.js';
import examRoutes from './routes/exam.js';
import adminRoutes from './routes/admin.js';
import apcsRoutes from './routes/apcs.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(cors({
  origin: process.env.FRONTEND_ORIGIN || true,
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(attachUser);

app.use('/api/auth', authRoutes);
app.use('/api/exam', examRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/apcs', apcsRoutes);

app.get('/api/health', (req, res) => res.json({ ok: true }));

// 靜態網站（原本的題庫 app）
const PUBLIC_DIR = path.join(__dirname, '..', '..', 'public');
app.use(express.static(PUBLIC_DIR));

app.use((req, res) => res.status(404).json({ error: 'Not found' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('[unhandled]', err);
  res.status(500).json({ error: '伺服器內部錯誤' });
});

const PORT = process.env.PORT || 3000;
runMigrations()
  .catch(err => console.error('[migrate] 執行遷移時發生未預期錯誤：', err.message))
  .finally(() => {
    app.listen(PORT, () => {
      console.log(`後端已啟動：http://localhost:${PORT}`);
    });
  });
