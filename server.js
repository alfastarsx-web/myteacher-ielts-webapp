/*
 * MyTeacher IELTS development API.
 * Production note: replace the DEV_USER fallback with the MyTeacher Identity
 * JWT exchange service, PostgreSQL/Redis, object storage and an AI queue.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT || 4173);
const ROOT = __dirname;
const DB_FILE = path.join(ROOT, '.dev-data.json');
const DEV_USER = { id: 'student-demo-001', name: 'Sardor', role: 'student', targetBand: 7.0, entitlement: 'ielts_academic' };

function loadDb() { try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch { return { attempts: {}, drafts: {}, events: [] }; } }
function saveDb(db) { fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2)); }
function json(res, status, body) { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); }
function readJson(req) { return new Promise((resolve, reject) => { let raw = ''; req.on('data', c => raw += c); req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(new Error('INVALID_JSON')); } }); }); }
function userFrom(req) {
  // Integration point: validate a short-lived, audience=ielts-web JWT here.
  // This dev server accepts only its own explicit development bearer token.
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (token && token !== 'dev-myteacher-token') return null;
  return DEV_USER;
}
function sendFile(req, res) {
  const raw = req.url === '/' ? '/index.html' : decodeURIComponent(req.url.split('?')[0]);
  const safe = path.normalize(raw).replace(/^\.\.(\/|\\|$)/, '');
  const file = path.join(ROOT, safe);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return json(res, 404, { error: 'NOT_FOUND' });
  const type = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' }[path.extname(file)] || 'application/octet-stream';
  res.writeHead(200, { 'content-type': type, 'cache-control': file.endsWith('.html') ? 'no-cache' : 'public, max-age=300' }); fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (!url.pathname.startsWith('/api/')) return sendFile(req, res);
  const user = userFrom(req); if (!user) return json(res, 401, { error: 'UNAUTHORIZED' });
  try {
    const db = loadDb();
    if (req.method === 'POST' && url.pathname === '/api/auth/webview/exchange') return json(res, 200, { user, sessionExpiresAt: new Date(Date.now() + 5 * 60e3).toISOString(), bridgeVersion: '1.0' });
    if (req.method === 'GET' && url.pathname === '/api/learning-path') return json(res, 200, { targetBand: 7.0, currentEstimate: [6.0, 6.5], today: { id: 'tfng-001', skill: 'Reading', title: 'TFNG mastery', minutes: 22, xp: 60 }, dueVocabulary: 18, weakestType: { id: 'tfng', accuracy: 52, target: 75 } });
    if (req.method === 'POST' && url.pathname === '/api/attempts') {
      const payload = await readJson(req); const id = crypto.randomUUID(); const attempt = { id, userId: user.id, mode: payload.mode || 'practice', contentId: payload.contentId, state: 'in_progress', version: 1, answers: {}, elapsedSeconds: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }; db.attempts[id] = attempt; saveDb(db); return json(res, 201, { attempt, expiresAt: new Date(Date.now() + (payload.mode === 'mock' ? 42 : 8) * 60e3).toISOString() });
    }
    const attemptMatch = url.pathname.match(/^\/api\/attempts\/([^/]+)\/progress$/);
    if (req.method === 'PATCH' && attemptMatch) {
      const attempt = db.attempts[attemptMatch[1]]; if (!attempt || attempt.userId !== user.id) return json(res, 404, { error: 'ATTEMPT_NOT_FOUND' });
      const body = await readJson(req); if (Number(body.version) !== attempt.version) return json(res, 409, { error: 'VERSION_CONFLICT', attempt });
      attempt.answers = { ...attempt.answers, ...(body.answers || {}) }; attempt.elapsedSeconds = Math.max(attempt.elapsedSeconds, Number(body.elapsedSeconds) || 0); attempt.draft = body.draft ?? attempt.draft; attempt.version++; attempt.updatedAt = new Date().toISOString(); saveDb(db); return json(res, 200, { attempt });
    }
    const submitMatch = url.pathname.match(/^\/api\/attempts\/([^/]+)\/submit$/);
    if (req.method === 'POST' && submitMatch) { const attempt = db.attempts[submitMatch[1]]; if (!attempt || attempt.userId !== user.id) return json(res, 404, { error: 'ATTEMPT_NOT_FOUND' }); attempt.state = 'submitted'; attempt.submittedAt = new Date().toISOString(); attempt.version++; saveDb(db); return json(res, 200, { attempt, scoring: attempt.contentId === 'writing-task-2' ? 'pending' : 'complete' }); }
    if (req.method === 'POST' && url.pathname === '/api/ai/writing-evaluations') { const body = await readJson(req); if (!body.essay || body.essay.trim().split(/\s+/).length < 15) return json(res, 422, { error: 'ESSAY_TOO_SHORT' }); return json(res, 202, { jobId: crypto.randomUUID(), status: 'completed', result: { estimatedRange: [6.0, 6.5], confidence: 'medium', criteria: { taskResponse: 6.0, coherence: 6.5, lexical: 6.0, grammar: 6.0 }, notice: 'Practice estimate — not an official IELTS result.' } }); }
    if (req.method === 'POST' && url.pathname === '/api/events') { const body = await readJson(req); db.events.push({ id: crypto.randomUUID(), userId: user.id, name: body.name, properties: body.properties || {}, createdAt: new Date().toISOString() }); saveDb(db); return json(res, 202, { accepted: true }); }
    return json(res, 404, { error: 'API_NOT_FOUND' });
  } catch (error) { return json(res, error.message === 'INVALID_JSON' ? 400 : 500, { error: error.message || 'SERVER_ERROR' }); }
});
server.listen(PORT, () => console.log(`MyTeacher IELTS dev server: http://127.0.0.1:${PORT}`));
