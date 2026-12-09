INSERT INTO permissions VALUES ('spm.view','spm'),('spm.manage','spm');
INSERT INTO role_permissions SELECT 'superadmin',code FROM permissions WHERE module='spm';

CREATE TABLE spm_rates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), jenis_data text NOT NULL, nomor_pelanggaran text,
 kode_pelanggaran text UNIQUE NOT NULL, deskripsi_pelanggaran text NOT NULL,
 amount numeric(18,2) CHECK(amount>=0), basis_pengenaan text, sanksi_tindakan text,
 keterangan text, halaman_pdf text, is_verified boolean NOT NULL DEFAULT false, active boolean NOT NULL DEFAULT true,
 CHECK (CASE WHEN kode_pelanggaran IN ('OP-006','OP-009','OP-028','OP-001') THEN amount IS NOT DISTINCT FROM 500000
   WHEN kode_pelanggaran='OP-021' THEN amount IS NOT DISTINCT FROM 1000000 ELSE true END)
);

CREATE FUNCTION spm_elapsed(stopped time,resumed time) RETURNS integer
 LANGUAGE sql IMMUTABLE STRICT AS $$
 SELECT (extract(epoch FROM resumed-stopped)::int / 60 + 1440) % 1440
$$;
CREATE TABLE spm_batches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), digest text NOT NULL UNIQUE, source text NOT NULL CHECK(source IN ('DISHUB','OPERATOR')),
 operator_name text,file_name text NOT NULL,raw_csv text,row_count integer NOT NULL, result jsonb,
 actor_id uuid NOT NULL REFERENCES staff, created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE spm_findings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), batch_id uuid NOT NULL REFERENCES spm_batches, bus_id uuid REFERENCES buses,
 source_identifier text NOT NULL, source_ref text, occurred_date date NOT NULL,occurred_time time,
 violation_code text NOT NULL REFERENCES spm_rates(kode_pelanggaran), operator_reported text,
 manual_mapping boolean NOT NULL DEFAULT false,
 status text NOT NULL DEFAULT 'Pending Review' CHECK(status IN ('Pending Review','Matched','Unmatched','Requires Clarification','Verified','Rejected','Klarifikasi Diajukan','Disetujui','Disanggah')),
 quantity numeric(14,3) NOT NULL DEFAULT 1 CHECK(quantity>0), explanation text, dishub_evidence text, operator_evidence text,
 dishub_stop_at time,dishub_resume_at time,operator_stop_at time,operator_resume_at time,
 dishub_reported_min integer CHECK(dishub_reported_min>=0),operator_reported_min integer CHECK(operator_reported_min>=0),
 dishub_duration_min integer GENERATED ALWAYS AS (coalesce(dishub_reported_min,spm_elapsed(dishub_stop_at,dishub_resume_at))) STORED,
 operator_duration_min integer GENERATED ALWAYS AS (coalesce(operator_reported_min,spm_elapsed(operator_stop_at,operator_resume_at))) STORED,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE NULLS NOT DISTINCT (source_identifier,occurred_date,occurred_time,violation_code,source_ref)
);
CREATE INDEX spm_finding_month ON spm_findings(occurred_date);
CREATE FUNCTION spm_finding_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE physical_operator text;
BEGIN
 IF NEW.operator_reported='Vendor Outsourcing SDM' AND NEW.bus_id IS NOT NULL THEN
   SELECT operator INTO physical_operator FROM buses WHERE id=NEW.bus_id FOR SHARE;
   IF NOT NEW.manual_mapping OR upper(btrim(physical_operator)) IS DISTINCT FROM 'PT AMI' THEN
     RAISE EXCEPTION 'Pilih bus PT AMI secara manual.' USING ERRCODE='23514';
   END IF;
 END IF;
 IF NEW.violation_code='OP-006' AND coalesce(NEW.operator_reported_min,spm_elapsed(NEW.operator_stop_at,NEW.operator_resume_at),-1)<180 THEN
   NEW.status:='Klarifikasi Diajukan';
 END IF;
 IF NEW.bus_id IS NOT NULL THEN INSERT INTO bus_usage VALUES(NEW.bus_id,'spm',NEW.id) ON CONFLICT DO NOTHING; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER spm_guard BEFORE INSERT OR UPDATE ON spm_findings FOR EACH ROW EXECUTE FUNCTION spm_finding_guard();

CREATE VIEW spm_reconciliation AS SELECT f.*, b.operator physical_operator,b.no_polisi,b.hull_no,
 CASE WHEN f.violation_code='OP-006' THEN coalesce(f.operator_duration_min,-1)<180 ELSE false END clarification,
 (f.status='Disetujui' AND f.bus_id IS NOT NULL AND nullif(btrim(b.operator),'') IS NOT NULL AND
   (f.operator_reported IS DISTINCT FROM 'Vendor Outsourcing SDM' OR (f.manual_mapping AND upper(btrim(b.operator))='PT AMI'))
   AND (f.violation_code<>'OP-006' OR coalesce(f.operator_duration_min,-1)>=180) AND r.active AND r.amount IS NOT NULL) eligible,
 r.amount rate, round(r.amount*f.quantity,2) nominal
 FROM spm_findings f LEFT JOIN buses b ON b.id=f.bus_id JOIN spm_rates r ON r.kode_pelanggaran=f.violation_code;

CREATE TABLE spm_penalties (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), finding_id uuid UNIQUE NOT NULL REFERENCES spm_findings,
 snapshot jsonb NOT NULL,amount numeric(30,2) NOT NULL,actor_id uuid NOT NULL REFERENCES staff, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 doc_status text NOT NULL DEFAULT 'Draft' CHECK(doc_status IN ('Draft','Under Review','Approved','Finalized'))
);
CREATE FUNCTION spm_capture_penalty() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE chosen record;
BEGIN
 PERFORM id FROM spm_findings WHERE id=NEW.finding_id FOR UPDATE;
 SELECT v.*,b.fleet_no,b.route,b.bus_type,r.basis_pengenaan INTO chosen FROM spm_reconciliation v
 JOIN buses b ON b.id=v.bus_id JOIN spm_rates r ON r.kode_pelanggaran=v.violation_code WHERE v.id=NEW.finding_id AND v.eligible FOR SHARE OF b,r;
 IF NOT FOUND THEN RAISE EXCEPTION 'Temuan tidak memenuhi syarat penetapan.' USING ERRCODE='23514'; END IF;
 NEW.snapshot:=to_jsonb(chosen)||jsonb_build_object('snapshot_at',clock_timestamp());
 NEW.amount:=chosen.nominal; RETURN NEW;
END $$;
CREATE TRIGGER spm_capture BEFORE INSERT ON spm_penalties FOR EACH ROW EXECUTE FUNCTION spm_capture_penalty();
CREATE FUNCTION spm_protect_penalty() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' OR OLD.doc_status='Finalized' OR (to_jsonb(NEW)-'doc_status') IS DISTINCT FROM (to_jsonb(OLD)-'doc_status') THEN
   RAISE EXCEPTION 'Snapshot penetapan terkunci.' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER spm_protect BEFORE UPDATE OR DELETE ON spm_penalties FOR EACH ROW EXECUTE FUNCTION spm_protect_penalty();
CREATE TABLE spm_audit(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_id uuid NOT NULL REFERENCES staff, action text NOT NULL,
 entity_id uuid NOT NULL, detail jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TRIGGER spm_audit_frozen BEFORE UPDATE OR DELETE ON spm_audit FOR EACH ROW EXECUTE FUNCTION reject_history_change();

INSERT INTO spm_rates (jenis_data,nomor_pelanggaran,kode_pelanggaran,deskripsi_pelanggaran,amount,basis_pengenaan,sanksi_tindakan,keterangan,halaman_pdf,is_verified) VALUES
 ('OPERASIONAL','1','OP-001','Pramudi menaikkan/menurunkan penumpang di lokasi selain TPKPU yang ditentukan tanpa persetujuan/instruksi, kecuali keadaan darurat','500000','per bus per lokasi kejadian tiap pelanggaran','Pramudi dikenakan sanksi pelanggaran berat',NULL,'1',false),
 ('OPERASIONAL','2','OP-002','Bus berputar arah di tengah rute tanpa petunjuk Ruang Kendali Utama/petugas lapangan atau di luar keadaan darurat','1000000','per bus tiap pelanggaran','Pramudi dikenakan sanksi pelanggaran',NULL,'1',false),
 ('OPERASIONAL','3','OP-003','Bus ditemukan kotor pada bagian luar/dalam termasuk mesin dan chasis, atau berbau tidak sedap','500000','per bus per hari',NULL,NULL,'1',false),
 ('OPERASIONAL','4','OP-004','Peralatan penunjang (APAR, palu pemecah kaca, kotak P3K) tidak berfungsi atau tidak tersedia saat pemeriksaan','1000000','per bus',NULL,NULL,'1',false),
 ('OPERASIONAL','5','OP-005','Bus gagal beroperasi sebelum beroperasi di Trayek Trans Jogja','500000','per bus','Bus digantikan armada cadangan',NULL,'2',false),
 ('OPERASIONAL','6','OP-006','Bus gagal beroperasi saat melayani Trayek Trans Jogja karena gangguan teknis/mekanis','500000','per bus','Bus dikeluarkan dari trayek dan digantikan armada cadangan','Operator wajib melaporkan nomor bus yang diganti dan bus pengganti kepada Dishub.','2',false),
 ('OPERASIONAL','7','OP-007','Pramudi/pramugara tidak melaporkan kerusakan mesin tiket dalam 1x12 jam dan/atau melakukan tindakan yang mengakibatkan kerusakan mesin tiket','500000','per kejadian (dokumen tidak menyebut basis per bus)','Sanksi pelanggaran ringan; bus dikeluarkan dari trayek dan diganti armada cadangan dengan mesin tiket normal',NULL,'2',false),
 ('OPERASIONAL','8','OP-008','Pramudi/pramugara tidak menghidupkan alat GPS di dalam bus','500000','per kejadian (basis tidak dirinci)','Sanksi pelanggaran sedang',NULL,'2',false),
 ('OPERASIONAL','9','OP-009','Bus kehabisan bahan bakar saat beroperasi tanpa alasan/kondisi yang dapat dibenarkan atau di luar keadaan darurat','500000','per kejadian (basis tidak dirinci)','Pada halaman berikutnya tercantum sanksi pelanggaran ringan bagi pramudi/pramugara',NULL,'2',false),
 ('OPERASIONAL','10','OP-010','Bus menabrak halte atau bus stop','1000000','per kejadian (basis tidak dirinci)','Pramudi dikenakan sanksi pelanggaran sedang; operator utama menanggung seluruh biaya perbaikan kerusakan',NULL,'3',false),
 ('OPERASIONAL','11','OP-011','Bus mengalami kecelakaan di trayek yang mengakibatkan korban luka atau meninggal dunia','1000000','per kejadian (basis tidak dirinci)','Pramudi dikenakan sanksi sedang hingga berat; diproses sesuai ketentuan yang berlaku','Diproses sesuai ketentuan peraturan perundangan.','3',false),
 ('OPERASIONAL','12','OP-012','Pramudi tidak melaksanakan instruksi Ruang Kendali Utama dan/atau petugas lapangan','500000','per kejadian (basis tidak dirinci)','Pramudi dikenakan sanksi pelanggaran sedang',NULL,'3',false),
 ('OPERASIONAL','13','OP-013','Melakukan operasi dan layanan di luar waktu operasi tanpa persetujuan Dishub','2500000','per kejadian (basis tidak dirinci)',NULL,NULL,'3',false),
 ('OPERASIONAL','14','OP-014','Melanggar rambu atau marka jalan, atau tidak mengenakan sabuk pengaman','500000','per pelanggaran','Diproses sesuai ketentuan peraturan perundangan',NULL,'3',false),
 ('OPERASIONAL','15','OP-015','Mengubah rute trayek pelayanan tanpa izin Ruang Kendali Utama atau petugas lapangan','1000000','per bus tiap pelanggaran',NULL,NULL,'4',false),
 ('OPERASIONAL','16','OP-016','Tidak memenuhi jumlah bus operasi sesuai kontrak/arahan kebutuhan armada tiap trayek tanpa alasan yang dapat dibenarkan','1000000','per bus',NULL,NULL,'4',false),
 ('OPERASIONAL','17','OP-017','Mengoperasikan bus melebihi jumlah yang ditetapkan tanpa izin Dishub/di luar kondisi darurat','1000000','per bus',NULL,NULL,'4',false),
 ('OPERASIONAL','18','OP-018','Tidak melakukan perawatan mesin bus sehingga emisi gas buang melanggar ketentuan dan terbukti melalui bukti pelanggaran','500000','per bus','Diproses sesuai ketentuan peraturan perundangan',NULL,'4',false),
 ('OPERASIONAL','19','OP-019','Parkir bus bukan di tempat/lokasi yang disediakan atau ditunjuk Dishub','500000','per bus tiap pelanggaran','Pramudi dikenakan sanksi pelanggaran ringan',NULL,'4',false),
 ('OPERASIONAL','20','OP-020','Pramudi mendahului jam operasional atau berjarak interval terlalu rapat dengan bus di depannya di luar kondisi darurat','500000','per bus tiap pelanggaran','Pramudi dikenakan sanksi pelanggaran sedang','Deskripsi berlanjut dari halaman 4 ke halaman 5.','4',false),
 ('OPERASIONAL','21','OP-021','Pramudi mengemudikan bus ugal-ugalan tanpa memperhatikan keselamatan berdasarkan laporan masyarakat atau temuan petugas','1000000','per bus tiap pelanggaran','Pramudi dikenakan sanksi pelanggaran sedang hingga berat',NULL,'5',false),
 ('OPERASIONAL','22','OP-022','Pramudi/pramugara/pramugari makan, merokok, atau menggunakan handphone di dalam bus saat beroperasi','500000','per kejadian (basis tidak dirinci)','Personel dikenakan sanksi pelanggaran sedang hingga berat',NULL,'5',false),
 ('OPERASIONAL','23','OP-023','Pramudi tidak memenuhi syarat keselamatan dan kenyamanan penumpang saat berhenti/singgah di TPKPU','500000','per bus tiap pelanggaran','Pramudi dikenakan sanksi pelanggaran sedang',NULL,'5',false),
 ('OPERASIONAL','24','OP-024','Pramudi/pramugara/pramugari terbukti membawa, mengonsumsi, atau dipengaruhi narkoba/obat berbahaya/minuman keras saat bertugas','10000000','per bus tiap pelanggaran','Sanksi pelanggaran berat dan proses hukum','Diproses sesuai ketentuan peraturan perundangan.','5',false),
 ('OPERASIONAL','25','OP-025','Pramudi/pramugara/pramugari terbukti membawa senjata api, senjata tajam, dan/atau bahan peledak saat bertugas','10000000','per bus tiap pelanggaran','Sanksi pelanggaran berat dan proses hukum','Diproses sesuai ketentuan peraturan perundangan.','6',false),
 ('OPERASIONAL','26','OP-026','Pramudi/pramugara/pramugari meminta pembayaran tarif di dalam bus atau bekerja sama menarik uang tanpa mekanisme yang benar','1000000','per bus tiap pelanggaran','Personel dikenakan sanksi berat; petugas yang terlibat diberhentikan dengan tidak hormat',NULL,'6',false),
 ('OPERASIONAL','27','OP-027','Pramudi menabrak sesama bus Trans Jogja selama operasional','500000','per bus tiap pelanggaran','Pramudi dikenakan sanksi sesuai kecelakaan yang ditimbulkan',NULL,'6',false),
 ('OPERASIONAL','28','OP-028','Pramudi mengemudikan bus melebihi batas kecepatan maksimal yang ditentukan','500000','per bus tiap pelanggaran','Pramudi dikenakan sanksi ringan hingga sedang','Batas kecepatan numerik tidak disebutkan pada butir ini.','6',false),
 ('OPERASIONAL','29','OP-029','Pramudi meninggalkan/turun dari bus saat bertugas tanpa alasan kuat atau izin petugas operasi/lapangan','500000','per bus tiap pelanggaran','Pramudi dikenakan sanksi ringan hingga sedang',NULL,'7',false),
 ('OPERASIONAL','30','OP-030','Pramudi/pramugara/pramugari tidak memakai seragam sesuai ketentuan atau tidak menampilkan identitas pribadi dan/atau bus','100000','per pelanggaran','Personel dikenakan sanksi ringan hingga sedang',NULL,'7',false),
 ('OPERASIONAL','31','OP-031','Pramudi/pramugara/pramugari atau petugas operasi berperilaku tidak sopan kepada penumpang','500000','per pelanggaran','Personel dikenakan sanksi pelanggaran sedang',NULL,'7',false),
 ('OPERASIONAL','32','OP-032','Bus dikemudikan pramudi lain yang tidak terdaftar tanpa izin Dishub','5000000','per pelanggaran','Pramudi atau personel yang memberi penugasan dapat dikenai sanksi berat',NULL,'7',false),
 ('OPERASIONAL','33','OP-033','Pramudi meninggalkan/tidak mengangkut penumpang di TPKPU tanpa alasan yang dapat dibenarkan/di luar kondisi darurat','500000','per pelanggaran','Pramudi dikenakan sanksi pelanggaran sedang',NULL,'7',false),
 ('OPERASIONAL','34','OP-034','Pramudi tidak berhenti di TPKPU yang memiliki penumpang naik/turun tanpa persetujuan Ruang Kendali Utama/Dishub dan tanpa alasan yang dapat dipertanggungjawabkan','500000','per pelanggaran','Pramudi dikenakan sanksi pelanggaran sedang',NULL,'8',false),
 ('OPERASIONAL','35','OP-035','Menggunakan ban vulkanisir pada bus Trans Jogja','1500000','per bus per ban yang digunakan','Wajib mengganti ban sesuai standar keselamatan; bus dikeluarkan dari trayek',NULL,'8',false),
 ('OPERASIONAL','36','OP-036','Kru bus memberikan keterangan tidak benar mengenai kinerja operasional bus','500000','per bus','Kru dikenakan sanksi ringan hingga sedang',NULL,'8',false),
 ('OPERASIONAL','37','OP-037','Pramugara/pramugari tidak melaporkan jumlah penumpang dengan benar kepada petugas berwenang','500000','per bus per pelanggaran','Pramugara/pramugari dikenai sanksi pelanggaran sedang',NULL,'8',false),
 ('OPERASIONAL','38','OP-038','Kerusakan perlengkapan interior untuk kenyamanan penumpang (kursi, handle, karpet lantai)','100000','per item kerusakan per hari operasi',NULL,NULL,'8',false),
 ('OPERASIONAL','39','OP-039','Identitas kendaraan tidak tersedia (papan trayek/rute depan-belakang bus dan nomor body)','500000','per bus','Bus harus dilengkapi identitas kendaraan',NULL,'9',false),
 ('OPERASIONAL','40','OP-040','Lampu isyarat darurat tidak tersedia atau rusak','500000','per bus','Bus harus dilengkapi',NULL,'9',false),
 ('OPERASIONAL','41','OP-041','Lapisan pada kaca samping kendaraan tidak sesuai ketentuan','500000','per bus','Bus harus dilengkapi',NULL,'9',false),
 ('OPERASIONAL','42','OP-042','Awak bus merusak, menutup, atau mengubah posisi CCTV','500000','per pelanggaran','Awak bus dikenakan sanksi pelanggaran sedang',NULL,'9',false),
 ('OPERASIONAL','43','OP-043','Fasilitas P3K tidak tersedia','500000','per bus','Bus harus dilengkapi',NULL,'9',false),
 ('OPERASIONAL','44','OP-044','Pintu keluar/masuk penumpang rusak atau tidak berfungsi','500000','per bus','Bus harus dilengkapi',NULL,'9',false),
 ('OPERASIONAL','45','OP-045','Lampu penerangan dalam bus rusak/tidak berfungsi','500000','per bus','Bus harus dilengkapi',NULL,'9',false),
 ('OPERASIONAL','46','OP-046','Bus beroperasi melebihi kapasitas angkut yang ditentukan','500000','per bus',NULL,NULL,'10',false),
 ('OPERASIONAL','47','OP-047','Fasilitas pengatur suhu di dalam bus rusak/tidak berfungsi','500000','per bus','Bus harus dilengkapi',NULL,'10',false),
 ('OPERASIONAL','48','OP-048','Bus tidak menyelesaikan layanan sampai titik akhir yang ditentukan','500000','per bus',NULL,NULL,'10',false),
 ('KETIDAKTERCAPAIAN_PENUMPANG',NULL,'PNP-001','Selisih target dan realisasi jumlah penumpang 1–1.000','500000','per periode perhitungan (akumulasi tahunan; detail periode tidak dirinci lebih lanjut)','Denda dihitung dan diakumulasi pada bulan terakhir tahun berjalan; dibayarkan melalui setor langsung kepada Pemerintah Daerah','Dokumen tidak mencantumkan rentang selisih 4.001–5.000.','11',false),
 ('KETIDAKTERCAPAIAN_PENUMPANG',NULL,'PNP-002','Selisih target dan realisasi jumlah penumpang 1.001–2.000','1000000','per periode perhitungan (akumulasi tahunan; detail periode tidak dirinci lebih lanjut)','Denda dihitung dan diakumulasi pada bulan terakhir tahun berjalan; dibayarkan melalui setor langsung kepada Pemerintah Daerah','Dokumen tidak mencantumkan rentang selisih 4.001–5.000.','11',false),
 ('KETIDAKTERCAPAIAN_PENUMPANG',NULL,'PNP-003','Selisih target dan realisasi jumlah penumpang 2.001–3.000','1500000','per periode perhitungan (akumulasi tahunan; detail periode tidak dirinci lebih lanjut)','Denda dihitung dan diakumulasi pada bulan terakhir tahun berjalan; dibayarkan melalui setor langsung kepada Pemerintah Daerah','Dokumen tidak mencantumkan rentang selisih 4.001–5.000.','11',false),
 ('KETIDAKTERCAPAIAN_PENUMPANG',NULL,'PNP-004','Selisih target dan realisasi jumlah penumpang 3.001–4.000','2000000','per periode perhitungan (akumulasi tahunan; detail periode tidak dirinci lebih lanjut)','Denda dihitung dan diakumulasi pada bulan terakhir tahun berjalan; dibayarkan melalui setor langsung kepada Pemerintah Daerah','Dokumen tidak mencantumkan rentang selisih 4.001–5.000.','11',false),
 ('KETIDAKTERCAPAIAN_PENUMPANG',NULL,'PNP-005','Selisih target dan realisasi jumlah penumpang lebih dari 5.000','2500000','per periode perhitungan (akumulasi tahunan; detail periode tidak dirinci lebih lanjut)','Denda dihitung dan diakumulasi pada bulan terakhir tahun berjalan; dibayarkan melalui setor langsung kepada Pemerintah Daerah','Dokumen tidak mencantumkan rentang selisih 4.001–5.000.','11',false);

CREATE UNIQUE INDEX spm_source_reference ON spm_findings(source_identifier,occurred_date,violation_code,source_ref) WHERE source_ref IS NOT NULL;
CREATE TABLE spm_pending_rows(
 batch_id uuid NOT NULL REFERENCES spm_batches, row_no integer NOT NULL,
 payload jsonb NOT NULL,PRIMARY KEY(batch_id,row_no)
);
ALTER TABLE spm_penalties ADD COLUMN monitoring_only boolean NOT NULL DEFAULT true CHECK(monitoring_only);
CREATE FUNCTION spm_lock_determined_finding() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT FROM spm_penalties WHERE finding_id=OLD.id) THEN
   RAISE EXCEPTION 'Temuan sudah memiliki penetapan.' USING ERRCODE='23514';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
CREATE TRIGGER spm_determined BEFORE UPDATE OR DELETE ON spm_findings FOR EACH ROW EXECUTE FUNCTION spm_lock_determined_finding();
