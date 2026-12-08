import { NextRequest, NextResponse } from "next/server";

// Rutas que no tienen versión /es — el middleware no debe tocarlas
const NO_REDIRECT_PATHS = [
  // El panel no tiene versión /es y la app instalada en el móvil lo abre
  // sin cookie de idioma: nunca redirigir.
  "/admin",
  // App del cliente de Entrenatzaile: enlace personal, sin versión /es.
  "/app",
  "/premios-mira",
  "/arrogante",
  "/gilipollas",
  "/aviso-legal",
  "/privacidad",
  "/cookies",
  "/entrenatzaile",
  "/magic",
  "/creadores",
  // Encuesta anónima de alumnos (QR de las tarjetas): una sola página en euskera.
  "/arreta",
  // Una sola página con selector ES/EU dentro, sin mirror en /es.
  "/quetal",
  // Opinión de familias tras un evento: igual, una página con selector ES/EU
  // (el idioma llega en ?l= desde el mail). /opinion/<evento> y la URL fija
  // de Mirariak.
  "/opinion",
  "/opinion-mirariak2026",
  // Tiene mirror en /es, pero el QR de la tarjeta del show familiar abre
  // siempre en euskera, con el botón ES a la vista: las familias son
  // euskaldunes con el móvil en castellano, y la redirección por idioma del
  // navegador las mandaba a /es/tumision.
  "/tumision",
  // Tarjeta de magia para adultos (QR): una sola página con selector ES/EU
  // dentro, sin mirror en /es. El QR impreso abre siempre /tarjeta.
  "/tarjeta",
  // Plataforma de magia del QR de los librillos: euskera y castellano en la
  // misma URL (el QR va impreso); el idioma va en la cookie `lang` y se elige
  // con el selector de la propia plataforma o con ?h=es / ?h=eu (abajo).
  "/magia-tailerrak",
  // Baja de los envíos a grupos (lib/grupos-envio.ts): una sola página con el
  // idioma en ?h=, que llega desde el pie del mail.
  "/correos",
];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hostname = request.headers.get("host") || "";

  // Subdominio dedicado: entrenatzaile.alainzulaika.com. La landing de
  // valoración gratuita vive en /valoracion (euskera) y /es/valoracion
  // (castellano), igual que el resto del sitio (bare path = eu, /es = es).
  //
  // La raíz redirige a /alivio, la landing del lead magnet del lumbago. Antes
  // iba a /guias, que sigue publicada y recibiendo su tráfico de campañas:
  // lo que cambia es sólo dónde cae quien entra por el dominio pelado.
  if (hostname.startsWith("entrenatzaile.")) {
    if (pathname === "/") {
      const url = request.nextUrl.clone();
      url.pathname = "/alivio";
      return NextResponse.redirect(url);
    }
    // Páginas legales: viven en la raíz del sitio, no bajo /entrenatzaile.
    // La de privacidad es la excepción: tiene su propia versión con la
    // estética de Entrenatzaile en /entrenatzaile/privacidad.
    if (
      NO_REDIRECT_PATHS.some(
        (p) => p !== "/entrenatzaile" && p !== "/privacidad" && (pathname === p || pathname.startsWith(p + "/"))
      )
    ) {
      return NextResponse.next();
    }
    const url = request.nextUrl.clone();
    url.pathname = `/entrenatzaile${pathname}`;
    return NextResponse.rewrite(url);
  }

  // Subdominio dedicado: creadores.alainzulaika.com. Una sola página, en la
  // raíz del subdominio, con la estética del sitio principal. Vive en el
  // fichero app/creadores/page.tsx, así que aquí se le pone el prefijo.
  //
  // Las páginas legales son la excepción, igual que en entrenatzaile: viven
  // en la raíz del sitio (/privacidad, /aviso-legal, /cookies) y el pie de la
  // landing enlaza a ellas. Sin esta salida, el rewrite las buscaría en
  // /creadores/privacidad, que no existe.
  if (hostname.startsWith("creadores.")) {
    if (
      NO_REDIRECT_PATHS.some(
        (p) => p !== "/entrenatzaile" && p !== "/creadores" && (pathname === p || pathname.startsWith(p + "/"))
      )
    ) {
      return NextResponse.next();
    }
    const url = request.nextUrl.clone();
    url.pathname = pathname === "/" ? "/creadores" : `/creadores${pathname}`;
    return NextResponse.rewrite(url);
  }

  // Plataforma de magia: ?h=es / ?h=eu fija el idioma (cookie `lang`, 1 año) y
  // se quita de la URL. Sin ?h ni cookie, la plataforma sale en euskera.
  if (pathname === "/magia-tailerrak" || pathname.startsWith("/magia-tailerrak/")) {
    const h = request.nextUrl.searchParams.get("h");
    if (h === "es" || h === "eu") {
      const url = request.nextUrl.clone();
      url.searchParams.delete("h");
      const res = NextResponse.redirect(url);
      res.cookies.set("lang", h, { path: "/", maxAge: 31536000, sameSite: "lax" });
      return res;
    }
    return NextResponse.next();
  }

  // Rutas sin versión /es: pasar siempre sin redirigir
  if (NO_REDIRECT_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    return NextResponse.next();
  }

  // If the user already has a language preference set, respect it
  if (request.cookies.has("lang")) return NextResponse.next();

  const acceptLang = request.headers.get("accept-language") ?? "";
  const primary = acceptLang.split(",")[0].split("-")[0].toLowerCase();
  const isBasque = primary === "eu";
  const isOnEsPage = pathname.startsWith("/es");

  if (!isBasque && !isOnEsPage) {
    // Redirect non-Basque browser to /es/ equivalent
    const url = request.nextUrl.clone();
    url.pathname = "/es" + (pathname === "/" ? "/" : pathname);
    const res = NextResponse.redirect(url);
    res.cookies.set("lang", "es", { path: "/", maxAge: 31536000 });
    return res;
  }

  // Set Basque preference so we stop checking on every request
  const res = NextResponse.next();
  res.cookies.set("lang", "eu", { path: "/", maxAge: 31536000 });
  return res;
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon\\.ico|.*\\..*).*)" ],
};
