import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createServer as createViteServer } from 'vite';
import type { D1DatabaseLike, D1PreparedStatementLike, R2BucketLike, R2ObjectLike } from './src/server/env';
import { handleApiRequest } from './src/server/router';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_PATH = path.join(DATA_DIR, 'mdpsa.sqlite');
const R2_DIR = path.join(DATA_DIR, 'r2');

fs.mkdirSync(R2_DIR, { recursive: true });

const sqlite = new DatabaseSync(DB_PATH);
sqlite.exec('PRAGMA foreign_keys = ON;');

function runMigrations() {
  const migDir = path.resolve(process.cwd(), 'migrations');
  const files = fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    const sql = fs.readFileSync(path.join(migDir, file), 'utf-8');
    sqlite.exec(sql);
  }
}

runMigrations();

function createD1Adapter(db: DatabaseSync): D1DatabaseLike {
  const makeStmt = (query: string, boundValues: unknown[] = []): D1PreparedStatementLike => ({
    bind(...values: unknown[]) {
      return makeStmt(query, values);
    },
    async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
      const stmt = db.prepare(query);
      const row = stmt.get(...(boundValues as never[])) as Record<string, unknown> | undefined;
      if (!row) return null;
      if (colName) return (row[colName] as T) ?? null;
      return row as T;
    },
    async all<T = Record<string, unknown>>() {
      const stmt = db.prepare(query);
      const results = stmt.all(...(boundValues as never[])) as T[];
      return { results };
    },
    async run() {
      const stmt = db.prepare(query);
      const res = stmt.run(...(boundValues as never[]));
      return { success: true, meta: { changes: Number(res.changes ?? 0) } };
    },
  });

  return {
    prepare(query: string) {
      return makeStmt(query);
    },
    async batch(statements: D1PreparedStatementLike[]) {
      const out: unknown[] = [];
      for (const s of statements) out.push(await s.run());
      return out;
    },
    async exec(query: string) {
      db.exec(query);
      return { success: true };
    },
  };
}

function safeR2Path(key: string): string | null {
  const sanitized = key.replace(/[^a-zA-Z0-9._-]/g, '');
  if (!sanitized || sanitized !== key) return null;
  const resolved = path.resolve(R2_DIR, sanitized);
  if (!resolved.startsWith(R2_DIR + path.sep)) return null;
  return resolved;
}

const r2Adapter: R2BucketLike = {
  async get(key: string): Promise<R2ObjectLike | null> {
    const filePath = safeR2Path(key);
    if (!filePath || !fs.existsSync(filePath)) return null;
    const metaPath = `${filePath}.meta.json`;
    let contentType = 'application/octet-stream';
    if (fs.existsSync(metaPath)) {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as { contentType?: string };
      if (meta.contentType) contentType = meta.contentType;
    }
    const buf = fs.readFileSync(filePath);
    const arrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    return {
      body: arrayBuffer,
      httpMetadata: { contentType },
      async arrayBuffer() {
        return arrayBuffer;
      },
    };
  },
  async put(key: string, value: ArrayBuffer | Uint8Array | string, options?: { httpMetadata?: { contentType?: string } }) {
    const filePath = safeR2Path(key);
    if (!filePath) throw new Error('Invalid storage key');
    const data =
      typeof value === 'string'
        ? Buffer.from(value, 'utf-8')
        : value instanceof Uint8Array
          ? Buffer.from(value)
          : Buffer.from(new Uint8Array(value));
    fs.writeFileSync(filePath, data);
    fs.writeFileSync(`${filePath}.meta.json`, JSON.stringify({ contentType: options?.httpMetadata?.contentType ?? 'application/octet-stream' }));
  },
  async delete(key: string) {
    const filePath = safeR2Path(key);
    if (!filePath) return;
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    if (fs.existsSync(`${filePath}.meta.json`)) fs.unlinkSync(`${filePath}.meta.json`);
  },
};

const d1Adapter = createD1Adapter(sqlite);

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  // Forward all /api/* requests to the Cloudflare Workers-compatible router
  app.use('/api', express.raw({ type: '*/*', limit: '6mb' }), async (req, res) => {
    try {
      const origin = `${req.protocol}://${req.get('host')}`;
      const fullUrl = `${origin}${req.originalUrl}`;
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (typeof v === 'string') headers.set(k, v);
        else if (Array.isArray(v)) headers.set(k, v.join(', '));
      }

      const hasBody = !['GET', 'HEAD'].includes(req.method.toUpperCase());
      const bodyBuffer = hasBody && Buffer.isBuffer(req.body) && req.body.length > 0 ? new Uint8Array(req.body) : undefined;

      const webRequest = new Request(fullUrl, {
        method: req.method,
        headers,
        body: bodyBuffer,
      });

      const webResponse = await handleApiRequest(webRequest, {
        DB: d1Adapter,
        STORAGE: r2Adapter,
        JWT_SECRET: process.env.JWT_SECRET,
        ADMIN_BOOTSTRAP_PASSWORD: process.env.ADMIN_BOOTSTRAP_PASSWORD,
        APP_URL: process.env.APP_URL || origin,
      });

      res.status(webResponse.status);
      webResponse.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });
      const outBuf = Buffer.from(await webResponse.arrayBuffer());
      res.send(outBuf);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`MDPSA portal running on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error(err);
  process.exit(1);
});
