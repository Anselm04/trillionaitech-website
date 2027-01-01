BEGIN;
CREATE SCHEMA IF NOT EXISTS flagship;
REVOKE ALL ON SCHEMA flagship FROM PUBLIC;
CREATE TABLE IF NOT EXISTS flagship.enquiries (
  receipt uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid UNIQUE NOT NULL,
  product text NOT NULL CHECK (length(product) BETWEEN 1 AND 48),
  email text NOT NULL CHECK (length(email) BETWEEN 3 AND 254),
  brief text NOT NULL CHECK (length(brief) BETWEEN 10 AND 2000),
  reply_consent boolean NOT NULL CHECK (reply_consent),
  marketing_consent boolean NOT NULL DEFAULT false,
  received_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS flagship.outbox (
  receipt uuid PRIMARY KEY REFERENCES flagship.enquiries(receipt) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','processing','sent','failed')),
  attempts int NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  available_at timestamptz NOT NULL DEFAULT now()
);
-- Persist the inbox obligation before the first CRM call. The check also
-- rejects an older worker's attempt to complete a pending alert as CRM-only.
ALTER TABLE flagship.outbox ADD COLUMN IF NOT EXISTS alert_pending boolean
  NOT NULL DEFAULT false CHECK (NOT alert_pending OR state <> 'sent');
CREATE INDEX IF NOT EXISTS outbox_due ON flagship.outbox(available_at) WHERE state='pending';
REVOKE ALL ON ALL TABLES IN SCHEMA flagship FROM PUBLIC;
-- One transaction commits the lead and follow-up work, including on concurrent retries.
CREATE OR REPLACE FUNCTION flagship.accept_lead(
  rid uuid, slug text, address text, message text, permission boolean, marketing boolean
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE result uuid;
BEGIN
  INSERT INTO flagship.enquiries(request_id, product, email, brief, reply_consent, marketing_consent)
  VALUES (rid, slug, address, message, permission, marketing)
  ON CONFLICT (request_id) DO NOTHING RETURNING receipt INTO result;
  IF result IS NOT NULL THEN
    INSERT INTO flagship.outbox(receipt) VALUES (result);
  ELSE
    SELECT receipt INTO result FROM flagship.enquiries
      WHERE request_id=rid AND product=slug AND email=address AND brief=message
      AND reply_consent=permission AND marketing_consent=marketing;
  END IF;
  RETURN result;
END; $$;
REVOKE ALL ON FUNCTION flagship.accept_lead(uuid,text,text,text,boolean,boolean) FROM PUBLIC;
COMMIT;
