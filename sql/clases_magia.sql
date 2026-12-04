-- ============================================================
-- Clases de magia online en grupo para niños (Navidad 2026) · 4-12-2026
-- Ejecutar a mano en el SQL editor de Supabase ANTES de desplegar.
-- NO EJECUTADO todavía (lo hace Alain). Idempotente: se puede ejecutar dos veces.
-- ============================================================
--
-- Reglas y precio en lib/clases-magia-reglas.ts. Lógica en lib/clases-magia.ts.
-- El webhook de Stripe (app/api/stripe/webhook) es la única fuente de verdad del
-- pago: una fila pasa a 'pagado' solo ahí. No toca ninguna tabla de la preventa
-- de la masterclass.

-- Una fila por intento de inscripción (sesión de Stripe Checkout): 1 niño por fila.
CREATE TABLE IF NOT EXISTS clases_magia_inscripciones (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Quien paga (madre, padre, tutor o quien regala) y su correo.
  email                  text NOT NULL,
  nombre_adulto          text,
  idioma                 text NOT NULL DEFAULT 'es',          -- idioma de la página: es | eu
  -- El niño o niña.
  nombre_nino            text NOT NULL,
  -- Para formar grupos (castellano si alguien no sabe euskera): 'euskera' | 'castellano'
  idioma_nino            text NOT NULL DEFAULT 'castellano' CHECK (idioma_nino IN ('euskera', 'castellano')),
  -- Regalo: quien regala es quien paga (nombre_adulto); el mensaje es para el niño.
  es_regalo              boolean NOT NULL DEFAULT false,
  mensaje_regalo         text,
  -- Correo de la familia del niño (solo en regalos, opcional): para mandarles el
  -- enlace de las clases en enero. No se les escribe antes.
  email_familia          text,
  -- Cuándo marcó la casilla de autorizar la grabación (madre, padre o tutor).
  consentimiento_grabacion_en timestamptz,
  -- Lo que se cobró y con qué precio de referencia (para saber el desglose después).
  importe_cent           int  NOT NULL,
  precio_base_cent       int  NOT NULL,
  iva_pct                int  NOT NULL,
  iva_incluido           boolean NOT NULL,
  estado                 text NOT NULL DEFAULT 'pendiente'
                         CHECK (estado IN ('pendiente', 'pagado', 'devuelto', 'devuelto_parcial', 'expirado')),
  devuelto_cent          int  NOT NULL DEFAULT 0,
  -- Compra de prueba de Alain (correo en clases_magia_config.correos_prueba):
  -- no ocupa plaza ni cuenta para el mínimo de 4.
  prueba                 boolean NOT NULL DEFAULT false,
  stripe_session_id      text UNIQUE,
  stripe_payment_intent  text,
  pagado_en              timestamptz,
  -- Lo que se le enseñó antes de pagar (precio, fechas, mínimo), literal.
  info_previa            text,
  -- Aviso para Alain (p. ej. pagó pero ya no había plaza).
  aviso                  text,
  -- Correo de confirmación a quien paga (se manda al confirmarse el pago).
  correo_enviado_en      timestamptz,
  correo_error           text,
  created_at             timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS clases_magia_inscripciones_email ON clases_magia_inscripciones (lower(email));
CREATE INDEX IF NOT EXISTS clases_magia_inscripciones_estado ON clases_magia_inscripciones (estado);

-- Cada devolución, con fecha y motivo.
-- motivo: minimo_no (no se llegó a 4) · desistimiento · manual
-- stripe_refund_id vacío = marcada como devuelta a mano (devuelta ya desde Stripe).
CREATE TABLE IF NOT EXISTS clases_magia_devoluciones (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inscripcion_id   uuid NOT NULL REFERENCES clases_magia_inscripciones (id),
  importe_cent     int  NOT NULL,
  motivo           text NOT NULL,
  nota             text,
  stripe_refund_id text,
  created_at       timestamptz NOT NULL DEFAULT now()
);

-- Ajustes que se cambian desde /admin → Clases de magia:
--   correos_prueba    correos de Alain que pueden comprar antes de abrir (separados por comas)
--   pdf_tarjeta_url   enlace al PDF de la tarjeta regalo (imprimible)
--   pdf_carta_url     enlace al PDF de la carta mágica
CREATE TABLE IF NOT EXISTS clases_magia_config (
  clave      text PRIMARY KEY,
  valor      text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Solo el servidor (service key) toca estas tablas.
ALTER TABLE clases_magia_inscripciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE clases_magia_devoluciones  ENABLE ROW LEVEL SECURITY;
ALTER TABLE clases_magia_config        ENABLE ROW LEVEL SECURITY;
