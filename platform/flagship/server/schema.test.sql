-- Run only on a disposable database after schema.sql.
BEGIN;
DO $$
DECLARE rid uuid := gen_random_uuid(); a uuid; b uuid;
BEGIN
  a := flagship.accept_lead(rid,'testlab','test@example.invalid','Check a booking system',true,false);
  b := flagship.accept_lead(rid,'testlab','test@example.invalid','Check a booking system',true,false);
  IF a IS NULL OR a IS DISTINCT FROM b OR (SELECT COUNT(*) FROM flagship.outbox WHERE receipt=a)<>1
    THEN RAISE EXCEPTION 'Replay created a duplicate or lost an event'; END IF;
  IF flagship.accept_lead(rid,'testlab','test@example.invalid','A different booking request',true,false) IS NOT NULL
    THEN RAISE EXCEPTION 'Reused identifier must conflict'; END IF;
  BEGIN
    PERFORM flagship.accept_lead(gen_random_uuid(),'testlab','test@example.invalid','Without consent',false,false);
    RAISE EXCEPTION 'Missing consent accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END; $$;
ROLLBACK;
