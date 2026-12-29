-- PEP-HOPE Platform Reference Schema (PostgreSQL / Supabase)
-- Matches the live table and column names used by backend/server.js.
-- NOTE: The live assessments table is named "assesments" (single 's').

CREATE TABLE IF NOT EXISTS students (
  student_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  department TEXT NOT NULL,
  year INTEGER NOT NULL,
  cgpa NUMERIC(4, 2) NOT NULL CHECK (cgpa >= 0 AND cgpa <= 10),
  attendance NUMERIC(5, 2) NOT NULL CHECK (attendance >= 0 AND attendance <= 100),
  communication_score NUMERIC(5, 2) CHECK (communication_score >= 0 AND communication_score <= 100),
  projects_count INTEGER DEFAULT 0,
  internship_experience TEXT DEFAULT 'No'
);

CREATE TABLE IF NOT EXISTS assesments (
  assessment_id BIGSERIAL PRIMARY KEY,
  student_id TEXT NOT NULL UNIQUE REFERENCES students(student_id) ON DELETE CASCADE,
  coding_score NUMERIC(5, 2) CHECK (coding_score >= 0 AND coding_score <= 100),
  dsa_score NUMERIC(5, 2) CHECK (dsa_score >= 0 AND dsa_score <= 100),
  aptitude_score NUMERIC(5, 2) CHECK (aptitude_score >= 0 AND aptitude_score <= 100)
);

CREATE TABLE IF NOT EXISTS programs (
  program_id TEXT PRIMARY KEY,
  program_name TEXT NOT NULL UNIQUE,
  description TEXT
);

CREATE TABLE IF NOT EXISTS preferences (
  preference_id BIGSERIAL PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(student_id) ON DELETE CASCADE,
  program_id TEXT NOT NULL REFERENCES programs(program_id) ON DELETE CASCADE,
  preference_rank INTEGER NOT NULL DEFAULT 1,
  UNIQUE (student_id, program_id)
);

CREATE TABLE IF NOT EXISTS batches (
  batch_id TEXT PRIMARY KEY,
  program_id TEXT NOT NULL REFERENCES programs(program_id) ON DELETE CASCADE,
  batch_name TEXT NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity >= 0)
);

CREATE TABLE IF NOT EXISTS eligibility_results (
  eligibility_id BIGSERIAL PRIMARY KEY,
  student_id TEXT NOT NULL UNIQUE REFERENCES students(student_id) ON DELETE CASCADE,
  is_eligible BOOLEAN NOT NULL,
  eligibility_score NUMERIC(5, 2),
  reason TEXT,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rankings (
  ranking_id BIGSERIAL PRIMARY KEY,
  student_id TEXT NOT NULL UNIQUE REFERENCES students(student_id) ON DELETE CASCADE,
  total_score NUMERIC(6, 2) NOT NULL,
  rank_position INTEGER NOT NULL,
  ranked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS allocations (
  allocation_id BIGSERIAL PRIMARY KEY,
  student_id TEXT NOT NULL UNIQUE REFERENCES students(student_id) ON DELETE CASCADE,
  program_id TEXT NOT NULL REFERENCES programs(program_id),
  batch_id TEXT NOT NULL REFERENCES batches(batch_id),
  allocation_status TEXT NOT NULL DEFAULT 'proposed'
    CHECK (allocation_status IN ('proposed', 'approved', 'rejected')),
  allocated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS approvals (
  approval_id BIGSERIAL PRIMARY KEY,
  allocation_id BIGINT NOT NULL REFERENCES allocations(allocation_id) ON DELETE CASCADE,
  decision TEXT NOT NULL CHECK (decision IN ('approved', 'rejected')),
  reviewed_by TEXT NOT NULL,
  remarks TEXT,
  approved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  log_id BIGSERIAL PRIMARY KEY,
  action_type TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  performed_by TEXT NOT NULL,
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_users (
  admin_id BIGSERIAL PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Administrator',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ
);

-- If you connect with a publishable/anon key locally, ensure RLS does not block backend auth:
-- (For production, use SUPABASE_SERVICE_ROLE_KEY on the backend instead and enable RLS.)
-- ALTER TABLE admin_users DISABLE ROW LEVEL SECURITY;

-- Seed core training programs
INSERT INTO programs (program_id, program_name, description) VALUES
  ('P001', 'AI/ML', 'Artificial Intelligence and Machine Learning track'),
  ('P002', 'Data Science', 'Data Analytics, Statistics and Modeling track'),
  ('P003', 'Web Development', 'Full-Stack Web Engineering track'),
  ('P004', 'Cloud Computing', 'Cloud Infrastructure, DevOps and SRE track'),
  ('P005', 'Cybersecurity', 'Network Security and Ethical Hacking track')
ON CONFLICT (program_id) DO NOTHING;

-- Seed sample batches (adjust capacities to match cohort size)
INSERT INTO batches (batch_id, program_id, batch_name, capacity) VALUES
  ('B001', 'P001', 'AI/ML Batch A', 60),
  ('B002', 'P001', 'AI/ML Batch B', 60),
  ('B003', 'P002', 'Data Science Batch A', 60),
  ('B004', 'P002', 'Data Science Batch B', 40),
  ('B005', 'P003', 'Web Dev Batch A', 60),
  ('B006', 'P003', 'Web Dev Batch B', 40),
  ('B007', 'P004', 'Cloud Batch A', 60),
  ('B008', 'P005', 'Cybersecurity Batch A', 60)
ON CONFLICT (batch_id) DO NOTHING;
