CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('ADMIN','MANAGER','ENGINEER')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL UNIQUE,
  description TEXT DEFAULT ''
);

CREATE TABLE shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(80) NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  lead_id UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE handovers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(180) NOT NULL,
  shift_name VARCHAR(80) NOT NULL,
  summary TEXT NOT NULL,
  pending_items TEXT DEFAULT '',
  next_actions TEXT DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACKNOWLEDGED')),
  created_by UUID NOT NULL REFERENCES users(id),
  acknowledged_by UUID REFERENCES users(id),
  acknowledged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  severity VARCHAR(20) NOT NULL CHECK (severity IN ('LOW','MEDIUM','HIGH','CRITICAL')),
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','INVESTIGATING','RESOLVED')),
  service_name VARCHAR(120) NOT NULL DEFAULT 'General',
  created_by UUID NOT NULL REFERENCES users(id),
  assignee_id UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE systems (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(140) NOT NULL,
  system_type VARCHAR(80) NOT NULL,
  environment VARCHAR(40) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'OPERATIONAL' CHECK (status IN ('OPERATIONAL','DEGRADED','OUTAGE','MAINTENANCE')),
  description TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE system_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  system_id UUID NOT NULL REFERENCES systems(id),
  status VARCHAR(20) NOT NULL,
  note TEXT DEFAULT '',
  changed_by UUID NOT NULL REFERENCES users(id),
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE runbooks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(180) NOT NULL,
  category VARCHAR(100) NOT NULL DEFAULT 'General',
  content TEXT NOT NULL,
  owner_id UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  action VARCHAR(120) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_handovers_created_at ON handovers(created_at DESC);
CREATE INDEX idx_incidents_status ON incidents(status);
CREATE INDEX idx_incidents_created_at ON incidents(created_at DESC);
CREATE INDEX idx_systems_status ON systems(status);

-- Demo passwords are hashed with bcrypt. Change these demo credentials before deployment.
INSERT INTO users (name,email,password_hash,role) VALUES
('Alex Morgan','admin@opsrelay.local', crypt('Admin123!', gen_salt('bf')), 'ADMIN'),
('Sam Taylor','manager@opsrelay.local', crypt('Manager123!', gen_salt('bf')), 'MANAGER'),
('Jordan Lee','engineer@opsrelay.local', crypt('Engineer123!', gen_salt('bf')), 'ENGINEER');

INSERT INTO departments (name,description) VALUES
('Infrastructure Operations','Cloud, network and platform operations'),
('Application Operations','Business application support');

INSERT INTO systems (name,system_type,environment,status,description) VALUES
('Customer Portal','Web Application','Production','OPERATIONAL','Primary customer-facing portal'),
('Payments API','REST API','Production','DEGRADED','Payment processing service'),
('Identity Service','Authentication','Production','OPERATIONAL','Central authentication service'),
('Reporting Database','Database','Production','MAINTENANCE','Reporting data store');

INSERT INTO handovers (title,shift_name,summary,pending_items,next_actions,created_by)
SELECT 'Overnight operations handover','Night Shift','Payment API latency increased briefly. The service recovered but requires monitoring.','Review API latency dashboard during the first hour.','Check payment API health and update the handover.',id
FROM users WHERE email='admin@opsrelay.local';

INSERT INTO incidents (title,description,severity,status,service_name,created_by,assignee_id)
SELECT 'Elevated payment API latency','Intermittent response-time increase observed in the payment service.','HIGH','INVESTIGATING','Payments API',u.id,u2.id
FROM users u, users u2 WHERE u.email='manager@opsrelay.local' AND u2.email='engineer@opsrelay.local';

INSERT INTO runbooks (title,category,content,owner_id)
SELECT 'Payment API initial checks','Application Operations',
'1. Confirm the service status.\n2. Review recent deployments.\n3. Check dependency health.\n4. Capture timestamps and request IDs.\n5. Escalate to the application owner if latency persists.',
id FROM users WHERE email='manager@opsrelay.local';
