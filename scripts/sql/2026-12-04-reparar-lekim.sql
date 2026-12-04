-- Reparar los eventos de Lekim Animaciones (vie 18-dic-2026). Escrito el 4-12-2026; NO ejecutado.
--
-- Cuándo: DESPUÉS de hacer push de la rama fix/eventos-ficha y de que Vercel la haya
-- desplegado. Si se ejecuta antes, el cron viejo crearía la tarjeta del Mensaje 1 con la
-- plantilla antigua y en euskera (la ficha de Lekim no tiene idioma).
-- Dónde: Supabase → SQL Editor. Primero el bloque 0 solo (comprobar); luego del 1 al 6 de golpe.
--
-- Qué hace:
--   1. Crea la tabla de lápidas eventos_borrados (igual que sql/eventos_borrados.sql).
--   2. Deja lápida de los dos eventos cancelados, para que el espejo saque sus notas de
--      📅 EVENTOS (a 04 - ARCHIVO/📅 Eventos borrados) y no las vuelva a dar de alta.
--   3. Borra sus tarjetas abiertas en la Bandeja (hoy no hay ninguna) y los dos eventos
--      (sus pasos se van en cascada).
--   4. Enlaza el evento confirmado a la ficha de Lekim, con mensajes en castellano y
--      formato «varios locales / itinerante» (el espejo lo copia a la nota del vault).
--   5. Borra sus pasos pendientes sin tarjeta: el cron (o «Editar → Guardar cambios» en el
--      panel) los vuelve a crear con las reglas de ahora.
--   6. SELECT final para ver cómo queda.
-- Después: /admin → Eventos → Lekim → Editar → «Guardar cambios» sin tocar nada. Así sale ya
-- la tarjeta del Mensaje 1 en la Bandeja de Magia (si no, sale en la próxima pasada del cron).

-- ============================================================================
-- 0 · COMPROBAR ANTES (solo lectura). Tiene que salir exactamente esto:
--   06355d8e… · «2026-12-18 Lekim Animaciones — Magia itinerante por bares» · confirmado · show · ficha vacía · 1191.85 / 1044.1
--   0a9c9696… · «2026-12-19 Lekim Animaciones — Magia itinerante por bares» · cancelado · show · ficha vacía · 1083.5 / 935.75
--   f0c5bf08… · «2026-12-18 Lekim Animaciones · Sesión» · cancelado · recurrente · ficha 8d32e6c2… · 1191.85
--   y la ficha 8d32e6c2… «Lekim Animaciones», carril magia, «7 Ganado».
-- Si sale otra cosa (otro evento de Lekim, otro estado, importes distintos), NO sigas.
-- ============================================================================
SELECT e.id, e.nombre, e.estado_evento, e.tipo, e.ficha_id,
       e.frontmatter->>'importe_total' AS total, e.frontmatter->>'importe_neto' AS a_transferir,
       (SELECT count(*) FROM eventos_pasos p WHERE p.evento_id = e.id) AS pasos,
       (SELECT count(*) FROM eventos_pasos p JOIN crm_tareas t ON t.id = p.tarea_id
         WHERE p.evento_id = e.id AND t.estado IN ('revisar', 'pendiente', 'error')) AS tarjetas_abiertas
FROM eventos e
WHERE e.nombre ILIKE '%lekim%'
ORDER BY e.creado_en;

SELECT id, nombre, carril, estado, idioma FROM crm_fichas WHERE id = '8d32e6c2-90c0-4ec0-9180-778f78b3787a';

-- ============================================================================
-- 1 a 6 · REPARAR (todo o nada)
-- ============================================================================
BEGIN;

-- 1 · Tabla de lápidas (si ya existe, no hace nada).
CREATE TABLE IF NOT EXISTS eventos_borrados (
  nombre text PRIMARY KEY,
  evento_id uuid,
  borrado_en timestamptz NOT NULL DEFAULT now(),
  nota_movida_en timestamptz
);
ALTER TABLE eventos_borrados ENABLE ROW LEVEL SECURITY;

-- 2 · Lápidas de los dos cancelados (solo si siguen cancelados y son de Lekim).
INSERT INTO eventos_borrados (nombre, evento_id)
SELECT nombre, id FROM eventos
WHERE id IN ('f0c5bf08-c227-40a3-9805-7acd3cd31d1f', '0a9c9696-e6a6-4658-8469-0bc555fa22e3')
  AND estado_evento = 'cancelado' AND nombre ILIKE '%lekim%'
ON CONFLICT (nombre) DO UPDATE SET evento_id = EXCLUDED.evento_id, borrado_en = now(), nota_movida_en = NULL;

-- 3 · Sus tarjetas abiertas en la Bandeja y los dos eventos (los pasos se van en cascada).
DELETE FROM crm_tareas
WHERE estado IN ('revisar', 'pendiente', 'error')
  AND id IN (
    SELECT p.tarea_id FROM eventos_pasos p JOIN eventos e ON e.id = p.evento_id
    WHERE e.id IN ('f0c5bf08-c227-40a3-9805-7acd3cd31d1f', '0a9c9696-e6a6-4658-8469-0bc555fa22e3')
      AND e.estado_evento = 'cancelado' AND p.tarea_id IS NOT NULL
  );

DELETE FROM eventos
WHERE id IN ('f0c5bf08-c227-40a3-9805-7acd3cd31d1f', '0a9c9696-e6a6-4658-8469-0bc555fa22e3')
  AND estado_evento = 'cancelado' AND nombre ILIKE '%lekim%';

-- 4 · Enlazar el confirmado a la ficha. idioma y formato van en _panel para que el espejo
--     los escriba en la nota del vault (cliente_ficha ya es [[Lekim Animaciones]] en la nota).
UPDATE eventos
SET ficha_id = '8d32e6c2-90c0-4ec0-9180-778f78b3787a',
    cliente_ficha = 'Lekim Animaciones',
    frontmatter = frontmatter || '{"idioma": "es", "formato": "itinerante", "_panel": ["idioma", "formato"]}'::jsonb,
    actualizado_en = now()
WHERE id = '06355d8e-8fe7-4aca-ab4c-1a4a9eb2cb6a' AND estado_evento = 'confirmado';

-- 5 · Regenerar sus pasos: fuera los pendientes sin tarjeta (lo hecho o «no aplica» se queda;
--     el cartel está en «no aplica» y la nota del vault dice cartel_enviado: "-", así que
--     vuelve a salir igual). Los recrea el cron con las fechas de lib/eventos-protocolo.ts.
DELETE FROM eventos_pasos
WHERE evento_id = '06355d8e-8fe7-4aca-ab4c-1a4a9eb2cb6a'
  AND estado = 'pendiente' AND tarea_id IS NULL;

COMMIT;

-- 6 · Cómo queda: un solo evento de Lekim, confirmado, con ficha, idioma es y formato itinerante;
--     pasos: solo el cartel («no aplica») hasta que pase el cron o guardes en el panel.
SELECT e.id, e.nombre, e.estado_evento, e.tipo, e.ficha_id,
       e.frontmatter->>'idioma' AS idioma, e.frontmatter->>'formato' AS formato,
       (SELECT string_agg(p.clave || ':' || p.estado, ', ' ORDER BY p.clave) FROM eventos_pasos p WHERE p.evento_id = e.id) AS pasos
FROM eventos e
WHERE e.nombre ILIKE '%lekim%';

SELECT * FROM eventos_borrados ORDER BY borrado_en DESC;
