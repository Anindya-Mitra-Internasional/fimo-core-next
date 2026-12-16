-- Mode warna tetap mengikuti perangkat. Hanya preferensi antarmuka lintas perangkat di sini.
ALTER TABLE staff ADD COLUMN ui_theme jsonb NOT NULL
  DEFAULT '{"style":"ux2","background":"mist"}'::jsonb
  CHECK (ui_theme IN (
    '{"style":"classic","background":"mist"}'::jsonb,
    '{"style":"classic","background":"plain"}'::jsonb,
    '{"style":"ux2","background":"mist"}'::jsonb,
    '{"style":"ux2","background":"plain"}'::jsonb
  ));
