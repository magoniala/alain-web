-- /opinion/tarjeta (9-dic-2026): pregunta «¿a qué evento viniste?».
-- Aplicar a mano en Supabase DESPUÉS del push. Hasta entonces la API guarda
-- la opinión sin este campo (ver app/api/opinion/route.ts).
ALTER TABLE opiniones_familias ADD COLUMN IF NOT EXISTS contexto text;
