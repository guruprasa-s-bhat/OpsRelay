require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const swaggerUi = require('swagger-ui-express');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
const port = Number(process.env.PORT || 4000);
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 24) {
  throw new Error('JWT_SECRET must be set and contain at least 24 characters.');
}

app.use(helmet());
app.use(cors({ origin: (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',') }));
app.use(express.json({ limit: '1mb' }));
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 300 }));

const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const roles = (...allowed) => (req, res, next) => {
  if (!req.user || !allowed.includes(req.user.role)) return res.status(403).json({ message: 'You do not have permission to perform this action.' });
  next();
};
const authenticate = asyncRoute(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Please sign in.' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const result = await pool.query('SELECT id, name, email, role FROM users WHERE id = $1 AND active = true', [payload.sub]);
    if (!result.rowCount) return res.status(401).json({ message: 'Account is unavailable.' });
    req.user = result.rows[0];
    next();
  } catch {
    return res.status(401).json({ message: 'Your session is invalid or expired. Please sign in again.' });
  }
});

app.get('/health', asyncRoute(async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'ok', database: 'connected' });
}));

app.get('/metrics', authenticate, roles('ADMIN', 'MANAGER'), asyncRoute(async (_req, res) => {
  const [users, incidents, handovers] = await Promise.all([
    pool.query('SELECT count(*)::int AS count FROM users WHERE active = true'),
    pool.query("SELECT count(*)::int AS count FROM incidents WHERE status <> 'RESOLVED'"),
    pool.query("SELECT count(*)::int AS count FROM handovers WHERE status = 'PENDING'")
  ]);
  res.json({ activeUsers: users.rows[0].count, openIncidents: incidents.rows[0].count, pendingHandovers: handovers.rows[0].count });
}));

app.post('/api/auth/login', asyncRoute(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!email || !password) return res.status(400).json({ message: 'Email and password are required.' });
  const result = await pool.query('SELECT id, name, email, role, password_hash FROM users WHERE email = $1 AND active = true', [email]);
  if (!result.rowCount || !(await bcrypt.compare(password, result.rows[0].password_hash))) {
    return res.status(401).json({ message: 'Invalid email or password.' });
  }
  const user = result.rows[0];
  const token = jwt.sign({ sub: user.id, role: user.role }, JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '8h' });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
}));

app.get('/api/auth/me', authenticate, (req, res) => res.json({ user: req.user }));

app.get('/api/dashboard', authenticate, asyncRoute(async (_req, res) => {
  const [openIncidents, pendingHandovers, systems, recentIncidents] = await Promise.all([
    pool.query("SELECT count(*)::int AS count FROM incidents WHERE status <> 'RESOLVED'"),
    pool.query("SELECT count(*)::int AS count FROM handovers WHERE status = 'PENDING'"),
    pool.query("SELECT count(*)::int AS count FROM systems WHERE status <> 'OPERATIONAL'"),
    pool.query(`SELECT i.id, i.title, i.severity, i.status, i.created_at, u.name AS assignee
      FROM incidents i LEFT JOIN users u ON u.id = i.assignee_id
      ORDER BY i.created_at DESC LIMIT 5`)
  ]);
  res.json({
    openIncidents: openIncidents.rows[0].count,
    pendingHandovers: pendingHandovers.rows[0].count,
    systemsNeedingAttention: systems.rows[0].count,
    recentIncidents: recentIncidents.rows
  });
}));

app.get('/api/users', authenticate, roles('ADMIN', 'MANAGER'), asyncRoute(async (_req, res) => {
  const result = await pool.query('SELECT id, name, email, role FROM users WHERE active = true ORDER BY name');
  res.json(result.rows);
}));

app.get('/api/handovers', authenticate, asyncRoute(async (_req, res) => {
  const result = await pool.query(`SELECT h.*, u.name AS created_by_name, a.name AS acknowledged_by_name
    FROM handovers h JOIN users u ON u.id = h.created_by
    LEFT JOIN users a ON a.id = h.acknowledged_by
    ORDER BY h.created_at DESC`);
  res.json(result.rows);
}));

app.post('/api/handovers', authenticate, asyncRoute(async (req, res) => {
  const { title, shift_name, summary, pending_items, next_actions } = req.body;
  if (!title || !shift_name || !summary) return res.status(400).json({ message: 'Title, shift and summary are required.' });
  const result = await pool.query(
    `INSERT INTO handovers (title, shift_name, summary, pending_items, next_actions, created_by)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [title.trim(), shift_name, summary.trim(), pending_items || '', next_actions || '', req.user.id]
  );
  res.status(201).json(result.rows[0]);
}));

app.post('/api/handovers/:id/acknowledge', authenticate, asyncRoute(async (req, res) => {
  const result = await pool.query(
    `UPDATE handovers SET status='ACKNOWLEDGED', acknowledged_by=$1, acknowledged_at=now()
     WHERE id=$2 AND status='PENDING' RETURNING *`,
    [req.user.id, req.params.id]
  );
  if (!result.rowCount) return res.status(404).json({ message: 'Pending handover not found.' });
  res.json(result.rows[0]);
}));

app.get('/api/incidents', authenticate, asyncRoute(async (_req, res) => {
  const result = await pool.query(`SELECT i.*, u.name AS assignee_name, c.name AS creator_name
    FROM incidents i LEFT JOIN users u ON u.id=i.assignee_id
    JOIN users c ON c.id=i.created_by ORDER BY i.created_at DESC`);
  res.json(result.rows);
}));

app.post('/api/incidents', authenticate, asyncRoute(async (req, res) => {
  const { title, description, severity, service_name } = req.body;
  if (!title || !description || !severity) return res.status(400).json({ message: 'Title, description and severity are required.' });
  if (!['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(severity)) return res.status(400).json({ message: 'Invalid severity.' });
  const result = await pool.query(
    `INSERT INTO incidents (title, description, severity, service_name, created_by)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [title.trim(), description.trim(), severity, service_name || 'General', req.user.id]
  );
  res.status(201).json(result.rows[0]);
}));

app.patch('/api/incidents/:id', authenticate, asyncRoute(async (req, res) => {
  const { status, assignee_id } = req.body;
  if (status && !['OPEN', 'INVESTIGATING', 'RESOLVED'].includes(status)) return res.status(400).json({ message: 'Invalid status.' });
  if (assignee_id !== undefined && !['ADMIN', 'MANAGER'].includes(req.user.role)) return res.status(403).json({ message: 'Only managers can assign incidents.' });
  const result = await pool.query(
    `UPDATE incidents SET status=COALESCE($1,status), assignee_id=COALESCE($2,assignee_id), updated_at=now()
     WHERE id=$3 RETURNING *`,
    [status || null, assignee_id || null, req.params.id]
  );
  if (!result.rowCount) return res.status(404).json({ message: 'Incident not found.' });
  res.json(result.rows[0]);
}));

app.get('/api/systems', authenticate, asyncRoute(async (_req, res) => {
  const result = await pool.query('SELECT * FROM systems ORDER BY name');
  res.json(result.rows);
}));

app.patch('/api/systems/:id/status', authenticate, roles('ADMIN', 'MANAGER'), asyncRoute(async (req, res) => {
  const { status, note } = req.body;
  if (!['OPERATIONAL', 'DEGRADED', 'OUTAGE', 'MAINTENANCE'].includes(status)) return res.status(400).json({ message: 'Invalid system status.' });
  const result = await pool.query('UPDATE systems SET status=$1, updated_at=now() WHERE id=$2 RETURNING *', [status, req.params.id]);
  if (!result.rowCount) return res.status(404).json({ message: 'System not found.' });
  await pool.query('INSERT INTO system_status_history (system_id, status, note, changed_by) VALUES ($1,$2,$3,$4)', [req.params.id, status, note || '', req.user.id]);
  res.json(result.rows[0]);
}));

app.get('/api/runbooks', authenticate, asyncRoute(async (_req, res) => {
  const result = await pool.query('SELECT r.*, u.name AS owner_name FROM runbooks r JOIN users u ON u.id=r.owner_id ORDER BY r.updated_at DESC');
  res.json(result.rows);
}));

app.post('/api/runbooks', authenticate, roles('ADMIN', 'MANAGER'), asyncRoute(async (req, res) => {
  const { title, category, content } = req.body;
  if (!title || !content) return res.status(400).json({ message: 'Title and content are required.' });
  const result = await pool.query('INSERT INTO runbooks (title, category, content, owner_id) VALUES ($1,$2,$3,$4) RETURNING *', [title.trim(), category || 'General', content.trim(), req.user.id]);
  res.status(201).json(result.rows[0]);
}));

const swagger = {
  openapi: '3.0.0',
  info: { title: 'OpsRelay API', version: '1.0.0', description: 'IT Operations Handover & Continuity Platform API' },
  servers: [{ url: 'http://localhost:4000' }],
  paths: {
    '/health': { get: { summary: 'Check API and database health', responses: { '200': { description: 'Healthy' } } } },
    '/api/auth/login': { post: { summary: 'Sign in', responses: { '200': { description: 'JWT and user profile' } } } },
    '/api/dashboard': { get: { summary: 'Dashboard summary', responses: { '200': { description: 'Dashboard metrics' } } } },
    '/api/handovers': { get: { summary: 'List handovers', responses: { '200': { description: 'Handover list' } } } },
    '/api/incidents': { get: { summary: 'List incidents', responses: { '200': { description: 'Incident list' } } } },
    '/api/systems': { get: { summary: 'List systems', responses: { '200': { description: 'System list' } } } }
  }
};
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swagger));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ message: 'An unexpected server error occurred.' });
});

app.listen(port, () => console.log(`OpsRelay API listening on port ${port}`));
