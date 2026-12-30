export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id serial PRIMARY KEY,
  email text NOT NULL UNIQUE,
  name text NOT NULL,
  role text NOT NULL CHECK (role IN ('marketing', 'advisor')),
  password_hash text NOT NULL
);
CREATE TABLE IF NOT EXISTS campaigns (
  id serial PRIMARY KEY,
  title text NOT NULL,
  event_type text NOT NULL,
  program text NOT NULL,
  event_local text NOT NULL,
  time_zone text NOT NULL,
  audience_type text NOT NULL,
  audience_notes text NOT NULL DEFAULT '',
  registration_goal integer NOT NULL CHECK (registration_goal > 0),
  budget_cents integer NOT NULL CHECK (budget_cents > 0),
  status text NOT NULL DEFAULT 'planning' CHECK (status IN ('planning', 'drafting', 'launched')),
  version integer NOT NULL DEFAULT 1,
  slug text NOT NULL UNIQUE,
  created_by integer NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  launched_at timestamptz
);
CREATE TABLE IF NOT EXISTS channel_options (
  id serial PRIMARY KEY,
  campaign_id integer NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  channel text NOT NULL,
  audience text NOT NULL,
  reason text NOT NULL,
  budget_cents integer NOT NULL CHECK (budget_cents >= 0),
  cpr_cents integer NOT NULL CHECK (cpr_cents > 0),
  selected boolean NOT NULL DEFAULT true,
  UNIQUE (campaign_id, channel)
);
CREATE TABLE IF NOT EXISTS assets (
  id serial PRIMARY KEY,
  campaign_id integer NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('ad', 'landing', 'form')),
  channel text NOT NULL DEFAULT '',
  content jsonb NOT NULL,
  version integer NOT NULL DEFAULT 1,
  approved_version integer,
  approved_by integer REFERENCES users(id),
  approved_at timestamptz,
  generator text NOT NULL,
  UNIQUE (campaign_id, type, channel)
);
CREATE TABLE IF NOT EXISTS launches (
  campaign_id integer PRIMARY KEY REFERENCES campaigns(id),
  launched_by integer NOT NULL REFERENCES users(id),
  launched_at timestamptz NOT NULL DEFAULT now(),
  snapshot jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS registrations (
  id serial PRIMARY KEY,
  campaign_id integer NOT NULL REFERENCES campaigns(id),
  name text NOT NULL,
  email text NOT NULL,
  consent_text text NOT NULL,
  consented_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, email)
);
CREATE TABLE IF NOT EXISTS audit_log (
  id serial PRIMARY KEY,
  user_id integer REFERENCES users(id),
  at timestamptz NOT NULL DEFAULT now(),
  action text NOT NULL,
  entity text NOT NULL,
  entity_id integer,
  campaign_id integer,
  details jsonb NOT NULL DEFAULT '{}'
);
CREATE OR REPLACE FUNCTION audit_is_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only';
END $$;
CREATE OR REPLACE TRIGGER audit_no_change BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_is_append_only();
`;
