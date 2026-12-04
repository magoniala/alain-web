-- Eventos borrados desde el panel (4-12-2026, /admin → Eventos → Borrar).
--
-- Al borrar un evento, lib/eventos.ts (borrarEvento) deja aquí su nombre. El espejo
-- (scripts/crm/espejo-eventos.mjs, pasada horaria del Mac) mueve su nota de
-- 🎩 MAGIA/📅 EVENTOS a 04 - ARCHIVO/📅 Eventos borrados y marca nota_movida_en.
-- Sin esta "lápida", el espejo vería la nota sin fila y la volvería a dar de alta.
-- Si se vuelve a crear un evento con el mismo nombre, su nota no se toca.

CREATE TABLE IF NOT EXISTS eventos_borrados (
  nombre text PRIMARY KEY,                  -- nombre de la nota del vault, sin .md
  evento_id uuid,                           -- id que tenía (ya no existe)
  borrado_en timestamptz NOT NULL DEFAULT now(),
  nota_movida_en timestamptz                -- la pone el espejo al archivar la nota (o al ver que no había nota)
);

ALTER TABLE eventos_borrados ENABLE ROW LEVEL SECURITY;
