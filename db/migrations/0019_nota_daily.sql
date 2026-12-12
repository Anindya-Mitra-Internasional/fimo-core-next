-- Serialize cutover with old writers. Keep all historical numbers and PDFs.
LOCK TABLE notas IN SHARE ROW EXCLUSIVE MODE;
CREATE TABLE nota_daily_counters (
  document_day date PRIMARY KEY,
  last_no integer NOT NULL CHECK (last_no BETWEEN 1 AND 999)
);

-- Use the printed date even when an old body has another doc_date.
INSERT INTO nota_daily_counters
SELECT to_date(right(number,4)||'.'||left(number,5),'YYYY.MM.DD'),max(substr(number,7,3)::integer)
FROM notas WHERE number ~ '^[0-9]{2}[.][0-9]{2}[.][0-9]{3}/AMI/U[.]6[.]10/NDN/[0-9]{4}$'
GROUP BY 1;

-- Old audits have no serial. Reserve the monthly ceiling on days with deleted drafts.
WITH missing AS (
  SELECT DISTINCT (a.occurred_at AT TIME ZONE 'Asia/Jakarta')::date AS day
  FROM file_audit a WHERE a.action IN ('nota.create','nota.replace')
    AND NOT EXISTS (SELECT FROM notas n WHERE n.id=a.entity_id)
)
INSERT INTO nota_daily_counters
SELECT day,c.last_no FROM missing JOIN nota_counters c ON c.month=date_trunc('month',day)::date
ON CONFLICT(document_day) DO UPDATE SET last_no=greatest(nota_daily_counters.last_no,excluded.last_no);

CREATE OR REPLACE FUNCTION nota_on_create() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE d date;seq integer;
BEGIN
 IF NEW.status<>'DRAFT' OR NEW.signed_by IS NOT NULL OR NEW.signature_revision<>0 THEN RAISE EXCEPTION 'Nota baru harus DRAFT.' USING ERRCODE='23514'; END IF;
 IF NEW.replaces IS NOT NULL AND NOT EXISTS(SELECT FROM notas WHERE id=NEW.replaces AND status='FINAL') THEN
   RAISE EXCEPTION 'Surat pengganti merujuk nota FINAL.' USING ERRCODE='23514';
 END IF;
 NEW.created_at:=statement_timestamp();
 d:=coalesce(nullif(NEW.body->>'doc_date','')::date,(NEW.created_at AT TIME ZONE 'Asia/Jakarta')::date);
 IF NOT (d BETWEEN DATE '0001-01-01' AND DATE '9999-12-31') THEN
   RAISE EXCEPTION 'Tanggal Nota tidak valid.' USING ERRCODE='23514';
 END IF;
 NEW.body:=jsonb_set(NEW.body,'{doc_date}',to_jsonb(to_char(d,'YYYY-MM-DD')));
 INSERT INTO nota_daily_counters VALUES(d,1)
 ON CONFLICT(document_day) DO UPDATE SET last_no=nota_daily_counters.last_no+1
 WHERE nota_daily_counters.last_no<999 RETURNING last_no INTO seq;
 IF seq IS NULL THEN RAISE EXCEPTION 'Nomor Nota harian habis.' USING ERRCODE='P0019'; END IF;
 NEW.number:=to_char(d,'MM.DD.')||lpad(seq::text,3,'0')||'/AMI/U.6.10/NDN/'||to_char(d,'YYYY');
 RETURN NEW;
END $$;

CREATE FUNCTION lock_nota_day() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'Tanggal Nota terkunci.' USING ERRCODE='23514';
END $$;
CREATE TRIGGER nota_day_fixed BEFORE UPDATE ON notas FOR EACH ROW
 WHEN ((NEW.body->>'doc_date') IS DISTINCT FROM (OLD.body->>'doc_date'))
 EXECUTE FUNCTION lock_nota_day();
