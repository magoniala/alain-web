-- ============================================================
-- CRM · Vías F1: vía, público, condición y tirada (2026-12-01)
-- Ejecutar a mano en el SQL editor de Supabase, DESPUÉS de crm-magia.sql y
-- crm-aprendizaje.sql. Idempotente: se puede ejecutar dos veces.
--
-- Diseño: vault, «2026-11-23 Diseño — Vías del CRM y buscador de negocios»
-- (§1.2-§1.4 y §2) y su encargo F1.
--
--   via       charlas | fiestas | empresas | entrenatzaile | software
--   publico   agencia | intermediario | empresa | organizador | hosteleria |
--             institucion | ayuntamiento | asociacion | colegio | particular | lead
--             (texto libre a propósito: un público nuevo no pide migración)
--   condicion nuevo | antiguo | recuperar | referido | no_contactar
--   tirada    texto libre, vacío si no va en ninguna
--
-- `segmento` NO se toca: lo leen las bases de Obsidian (Antiguos.base) hasta F2.
-- Las tablas charlas_* no se tocan: su vía es Charlas sin necesidad de campo.
--
-- Orden: 1) este SQL · 2) push del código · 3) relleno
-- (node scripts/crm/rellenar-vias.mjs --aplicar, tras validar la lista).
-- El código nuevo pide estas columnas: no hagas push antes de ejecutar esto.
-- ============================================================

ALTER TABLE crm_fichas ADD COLUMN IF NOT EXISTS via text;
ALTER TABLE crm_fichas ADD COLUMN IF NOT EXISTS publico text;
ALTER TABLE crm_fichas ADD COLUMN IF NOT EXISTS condicion text;
ALTER TABLE crm_fichas ADD COLUMN IF NOT EXISTS tirada text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'crm_fichas_via_chk') THEN
    ALTER TABLE crm_fichas ADD CONSTRAINT crm_fichas_via_chk
      CHECK (via IS NULL OR via IN ('charlas','fiestas','empresas','entrenatzaile','software'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'crm_fichas_condicion_chk') THEN
    ALTER TABLE crm_fichas ADD CONSTRAINT crm_fichas_condicion_chk
      CHECK (condicion IS NULL OR condicion IN ('nuevo','antiguo','recuperar','referido','no_contactar'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS crm_fichas_via_idx ON crm_fichas (carril, via, condicion);

-- Los leads de Entrenatzaile nacen ya con su vía (los crea el formulario de los
-- anuncios, el panel o el alta del vault). Las fichas de magia sin vía la reciben
-- del motor cuando les toca algo (lib/crm-motor.ts, guardarViaCalculada).
CREATE OR REPLACE FUNCTION crm_fichas_via_lead() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.carril = 'entrenatzaile' THEN
    NEW.via := COALESCE(NEW.via, 'entrenatzaile');
    NEW.publico := COALESCE(NEW.publico, 'lead');
    NEW.condicion := COALESCE(NEW.condicion, 'nuevo');
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS crm_fichas_via_lead ON crm_fichas;
CREATE TRIGGER crm_fichas_via_lead BEFORE INSERT ON crm_fichas FOR EACH ROW EXECUTE FUNCTION crm_fichas_via_lead();

-- La vía viaja con cada tarjeta, corrección y propuesta de regla: así las
-- rachas y las reglas se cuentan por vía aunque la ficha cambie después.
ALTER TABLE crm_tareas ADD COLUMN IF NOT EXISTS via text;
ALTER TABLE crm_correcciones ADD COLUMN IF NOT EXISTS via text;
ALTER TABLE crm_reglas_propuestas ADD COLUMN IF NOT EXISTS via text;          -- NULL = regla común (todas las vías)
ALTER TABLE crm_reglas_propuestas ADD COLUMN IF NOT EXISTS regla_origen int;  -- reparto: nº de la regla común que se movería a la vía
CREATE INDEX IF NOT EXISTS crm_tareas_via_idx ON crm_tareas (carril, via, estado);

-- Quien inserte una tarjeta sin vía (motor, eventos, leads, correo entrante…)
-- hereda la de la ficha. Así no hay que tocar cada INSERT del código.
CREATE OR REPLACE FUNCTION crm_tareas_via_de_ficha() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.via IS NULL AND NEW.ficha_id IS NOT NULL THEN
    SELECT via INTO NEW.via FROM crm_fichas WHERE id = NEW.ficha_id;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS crm_tareas_via ON crm_tareas;
CREATE TRIGGER crm_tareas_via BEFORE INSERT ON crm_tareas FOR EACH ROW EXECUTE FUNCTION crm_tareas_via_de_ficha();

CREATE OR REPLACE FUNCTION crm_correcciones_via_de_tarea() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.via IS NULL AND NEW.tarea_id IS NOT NULL THEN
    SELECT COALESCE(t.via, f.via) INTO NEW.via
      FROM crm_tareas t LEFT JOIN crm_fichas f ON f.id = t.ficha_id
     WHERE t.id = NEW.tarea_id;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS crm_correcciones_via ON crm_correcciones;
CREATE TRIGGER crm_correcciones_via BEFORE INSERT ON crm_correcciones FOR EACH ROW EXECUTE FUNCTION crm_correcciones_via_de_tarea();

-- Pone la vía a las tarjetas y correcciones ya existentes, a partir de la de su
-- ficha. La llama rellenar-vias.mjs --aplicar al final (rpc). Idempotente: solo
-- toca filas sin vía. Devuelve cuántas ha tocado.
CREATE OR REPLACE FUNCTION crm_vias_derivadas() RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE nt int; nc int;
BEGIN
  UPDATE crm_tareas t SET via = f.via FROM crm_fichas f
   WHERE t.ficha_id = f.id AND t.via IS NULL AND f.via IS NOT NULL;
  GET DIAGNOSTICS nt = ROW_COUNT;
  UPDATE crm_correcciones c SET via = t.via FROM crm_tareas t
   WHERE c.tarea_id = t.id AND c.via IS NULL AND t.via IS NOT NULL;
  GET DIAGNOSTICS nc = ROW_COUNT;
  RETURN jsonb_build_object('tareas', nt, 'correcciones', nc);
END $$;

-- crm_conocimiento: SIN cambio de esquema. Las reglas aprendidas comunes siguen
-- en la clave 'reglas_aprendidas'; las de una vía van en 'reglas_aprendidas@<via>'
-- (p. ej. 'reglas_aprendidas@fiestas'). Por qué así y no con una columna `via`:
-- la clave primaria es (carril, clave), así que una columna no evitaría tener que
-- cambiar la clave de todos modos, y cambiar la PK es lo único que podría romper el
-- cargador de conocimiento, el editor del panel y cargar-conocimiento-magia.mjs.
-- Con el sufijo, lo que ya existe sigue siendo «común» sin tocar nada, y la IA
-- carga las comunes + las de su vía (lib/crm-ia.ts, filtro por clave).

-- Config opcional por vía (si no existe, vale la general magia_racha_para_automatico):
--   magia_racha_para_automatico@fiestas, @empresas, @charlas…
