import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import next from 'next';

// Force development mode if unset so Next.js dev server starts cleanly
if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = 'development';
}

const hostname = '0.0.0.0';
const port = 3000;
const logFile = '/tmp/wafir_dev_boot.log';

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  try {
    fs.appendFileSync(logFile, line);
  } catch {
    // ignore log write errors
  }
  console.log(msg);
}

// Clear any stale Next.js dev lock before starting
try {
  const lockPath = path.resolve(process.cwd(), '.next', 'dev', 'lock');
  if (fs.existsSync(lockPath)) {
    fs.unlinkSync(lockPath);
  }
} catch {
  // ignore lock cleanup errors
}

const app = next({ dev: true, hostname, port });
const handle = app.getRequestHandler();

app
  .prepare()
  .then(() => {
    const server = http.createServer((req, res) => {
      handle(req, res).catch((err) => {
        log(`Request error: ${err instanceof Error ? err.stack || err.message : String(err)}`);
        res.statusCode = 500;
        res.end('Internal server error');
      });
    });

    server.on('error', (err) => {
      log(`Server listen error: ${err instanceof Error ? err.stack || err.message : String(err)}`);
      process.exit(1);
    });

    server.listen(port, hostname, () => {
      log(`Wafir Next.js dev server ready on http://${hostname}:${port}`);
    });

    const shutdown = () => {
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 2000).unref();
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  })
  .catch((err) => {
    log(`Failed to prepare Next.js app: ${err instanceof Error ? err.stack || err.message : String(err)}`);
    process.exit(1);
  });
