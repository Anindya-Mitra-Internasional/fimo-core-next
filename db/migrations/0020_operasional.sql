INSERT INTO module_registry(code) VALUES ('operasional');
INSERT INTO permissions(code,module) VALUES
  ('operasional.view','operasional'), ('operasional.refresh','operasional');

CREATE TABLE operasional_fakta (
  periode date NOT NULL CHECK (extract(day FROM periode)=1),
  trayek text NOT NULL CHECK (btrim(trayek)<>''),
  metrik text NOT NULL CHECK (metrik IN
    ('load_factor','ritase','headway_menit','kecepatan_kmj','rtt_menit','km_tempuh','penumpang')),
  nilai numeric NOT NULL CHECK (nilai>=0),
  PRIMARY KEY (periode,trayek,metrik)
);
CREATE TABLE operasional_transaksi (
  periode date NOT NULL CHECK (extract(day FROM periode)=1),
  tipe_pembayaran text NOT NULL CHECK (btrim(tipe_pembayaran)<>''),
  jumlah_transaksi numeric NOT NULL CHECK (jumlah_transaksi>=0 AND jumlah_transaksi=trunc(jumlah_transaksi)),
  PRIMARY KEY (periode,tipe_pembayaran)
);
CREATE TABLE operasional_refresh_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  finished_at timestamptz,
  status text NOT NULL CHECK (status IN ('running','success','warning','failed')),
  rows_upserted integer NOT NULL DEFAULT 0,
  warnings jsonb NOT NULL DEFAULT '[]',
  triggered_by uuid NOT NULL REFERENCES staff(id)
);
