-- ============================================================
--  GUARDIAN SOS v2 — Complete Database Schema
--  Run this ENTIRE file in Supabase SQL Editor
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── PROFILES ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS profiles (
  id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name   TEXT NOT NULL,
  phone       TEXT,
  address     TEXT,
  dob         DATE,
  gender      TEXT CHECK (gender IN ('male','female','other','prefer_not_to_say')),
  blood_type  TEXT CHECK (blood_type IN ('A+','A-','B+','B-','O+','O-','AB+','AB-','Unknown')),
  role        TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  is_active   BOOLEAN DEFAULT TRUE,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ── MEDICAL RECORDS ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS medical_records (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id        UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  allergies      TEXT[],
  medications    TEXT[],
  conditions     TEXT[],
  blood_type     TEXT,
  doctor_name    TEXT,
  doctor_phone   TEXT,
  insurance_info TEXT,
  notes          TEXT,
  created_at     TIMESTAMPTZ DEFAULT NOW(),
  updated_at     TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

-- ── EMERGENCY CONTACTS ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS emergency_contacts (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id      UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  phone        TEXT NOT NULL,
  relationship TEXT,
  is_primary   BOOLEAN DEFAULT FALSE,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- ── SOS ALERTS (with live location update) ────────────────────
CREATE TABLE IF NOT EXISTS sos_alerts (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id             UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  emergency_type      TEXT NOT NULL,
  latitude            DOUBLE PRECISION,
  longitude           DOUBLE PRECISION,
  address             TEXT,
  message             TEXT,
  status              TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','resolved','cancelled')),
  location_updated_at TIMESTAMPTZ,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  resolved_at         TIMESTAMPTZ
);

-- ── ALERT NOTIFICATIONS ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS alert_notifications (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  alert_id      UUID NOT NULL REFERENCES sos_alerts(id) ON DELETE CASCADE,
  contact_id    UUID REFERENCES emergency_contacts(id) ON DELETE SET NULL,
  contact_name  TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  method        TEXT DEFAULT 'sms',
  status        TEXT DEFAULT 'sent' CHECK (status IN ('sent','delivered','failed','logged')),
  error_msg     TEXT,
  sent_at       TIMESTAMPTZ DEFAULT NOW()
);

-- ── AUTO-UPDATE TIMESTAMPS ────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_profiles_updated ON profiles;
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS trg_medical_updated ON medical_records;
CREATE TRIGGER trg_medical_updated BEFORE UPDATE ON medical_records
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ── ROW LEVEL SECURITY ────────────────────────────────────────
ALTER TABLE profiles             ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_records      ENABLE ROW LEVEL SECURITY;
ALTER TABLE emergency_contacts   ENABLE ROW LEVEL SECURITY;
ALTER TABLE sos_alerts           ENABLE ROW LEVEL SECURITY;
ALTER TABLE alert_notifications  ENABLE ROW LEVEL SECURITY;

-- Drop existing policies first (safe re-run)
DROP POLICY IF EXISTS "own_profile"       ON profiles;
DROP POLICY IF EXISTS "admin_profiles"    ON profiles;
DROP POLICY IF EXISTS "own_medical"       ON medical_records;
DROP POLICY IF EXISTS "admin_medical"     ON medical_records;
DROP POLICY IF EXISTS "own_contacts"      ON emergency_contacts;
DROP POLICY IF EXISTS "admin_contacts"    ON emergency_contacts;
DROP POLICY IF EXISTS "own_alerts"        ON sos_alerts;
DROP POLICY IF EXISTS "admin_alerts"      ON sos_alerts;
DROP POLICY IF EXISTS "own_notifs"        ON alert_notifications;
DROP POLICY IF EXISTS "admin_notifs"      ON alert_notifications;

CREATE POLICY "own_profile"    ON profiles           FOR ALL USING (auth.uid() = id);
CREATE POLICY "admin_profiles" ON profiles           FOR ALL USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));
CREATE POLICY "own_medical"    ON medical_records    FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "admin_medical"  ON medical_records    FOR ALL USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));
CREATE POLICY "own_contacts"   ON emergency_contacts FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "admin_contacts" ON emergency_contacts FOR ALL USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));
CREATE POLICY "own_alerts"     ON sos_alerts         FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "admin_alerts"   ON sos_alerts         FOR ALL USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));
CREATE POLICY "own_notifs"     ON alert_notifications FOR ALL USING (
  EXISTS (SELECT 1 FROM sos_alerts WHERE id = alert_id AND user_id = auth.uid())
);
CREATE POLICY "admin_notifs"   ON alert_notifications FOR ALL USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- ── ADMIN SEED INSTRUCTIONS ───────────────────────────────────
-- After running this schema:
-- 1. Go to Supabase Dashboard → Authentication → Users
-- 2. Create user with your admin email
-- 3. Copy the UUID, then run:
--    INSERT INTO profiles (id, full_name, role) VALUES ('<uuid>', 'Admin', 'admin');
