// Textos de la página de las clases de magia online en grupo (castellano y euskera).
// Solo lo ya decidido por Alain (notas del 1 y 2-dic-2026). Lo que depende de
// números (precio, fechas, plazas) sale de lib/clases-magia-textos.ts y reglas.
// El euskera es de Álex y está SIN REPASAR por Alain.

import type { Idioma } from "@/lib/clases-magia-reglas";

interface Seccion {
  titulo: string;
  parrafos: string[];
}

export interface Contenido {
  etiqueta: string;
  h1: string;
  entradilla: string;
  puntosClave: string[];
  enfoque: Seccion;
  lleva: { titulo: string; items: string[]; nota: string };
  cuando: { titulo: string; intro: string; nota: string };
  material: Seccion;
  idioma: Seccion;
  regalo: Seccion;
  quien: Seccion;
  minimo: Seccion;
  estado: Record<"antes" | "pendiente_aprobar" | "completa" | "cerrada", string>;
  form: {
    titulo: string;
    nino: string;
    mayor8: string;
    idiomaNino: string;
    idiomaEu: string;
    idiomaEs: string;
    regalo: string;
    regaloNo: string;
    regaloSi: string;
    adulto: string;
    adultoRegalo: string;
    email: string;
    mensaje: string;
    mensajeAyuda: string;
    continuar: string;
    antesDePagar: string;
    cambiar: string;
    cargando: string;
    errorGeneral: string;
    errorEmail: string;
    errores: Record<string, string>;
    privacidad: string;
  };
  gracias: { titulo: string; texto: string; regaloTitulo: string; regaloTexto: string; tarjeta: string; carta: string; confirmando: string; recargar: string; volver: string };
  quedan: (n: number) => string;
}

export const CONTENIDO: Record<Idioma, Contenido> = {
  es: {
    etiqueta: "Regalo de Navidad · Niala",
    h1: "Clases de magia online en grupo para niños y niñas",
    entradilla: "Cuatro clases en directo con Alain Zulaika, mago profesional, para aprender a apreciar la magia como arte, desde casa y en un grupo pequeño.",
    puntosClave: ["4 sesiones online en directo, de unos 45 minutos", "Los miércoles a las 18:00, desde el 13 de enero", "Desde 8 años · máximo 8 niños por grupo", "Solo hace falta una baraja y unas gomas"],
    enfoque: {
      titulo: "No es un curso de trucos",
      parrafos: [
        "Estas clases no van de aprender «un montón de trucos». Van de que tu hijo o tu hija aprenda a apreciar y disfrutar la magia como un arte poco habitual: no solo los trucos y los secretillos, también la teoría, la presentación, la puesta en escena y el respeto que se le debe.",
        "Por eso son clases en directo y no un curso grabado: cuántos juegos se aprenden depende del ritmo del grupo, y ahí lo humano gana.",
      ],
    },
    lleva: {
      titulo: "Qué se lleva",
      items: [
        "Como mínimo, 4 juegos trabajados en clase con calma, hasta que salgan.",
        "Las clases se graban y se suben a la plataforma magia-tailerrak, con acceso para el alumno (si salen niños, se les difumina la cara).",
        "De bonus: acceso al resto de juegos de los talleres, de distintos niveles. Sumando las clases y la plataforma, más de 14 juegos con sus explicaciones.",
      ],
      nota: "Que luego salgan de lujo depende de que practiquen en casa. Alain enseña; la práctica la ponen ellos.",
    },
    cuando: {
      titulo: "Cuándo",
      intro: "Cuatro miércoles a las 18:00, online y en directo, de unos 45 minutos cada sesión:",
      nota: "Los grupos son de 4 a 8 niños.",
    },
    material: { titulo: "Qué hace falta", parrafos: ["Una baraja de cartas y unas gomas elásticas. Por ahora no hay nada más que preparar."] },
    idioma: {
      titulo: "En qué idioma",
      parrafos: ["Las clases son bilingües según el grupo: si hay niños que no saben euskera, se dan en castellano. Si se apuntan muchos, se harán dos grupos."],
    },
    regalo: {
      titulo: "Si es un regalo",
      parrafos: ["Al apuntarte puedes marcar que es un regalo y escribir tu nombre y un mensaje. Incluye una tarjeta regalo para imprimir (PDF) y una carta mágica para el niño o la niña (PDF), para que la sorpresa sea completa."],
    },
    quien: {
      titulo: "Quién da las clases",
      parrafos: ["Alain Zulaika (Niala), mago profesional: 14 años haciendo magia y 12 haciendo shows."],
    },
    minimo: {
      titulo: "Y si no hay grupo",
      parrafos: ["Para que haya clase hace falta un mínimo de 4 niños. Si no se llega, se devuelve todo el dinero."],
    },
    estado: {
      antes: "Las inscripciones abren el sábado 12 de diciembre.",
      pendiente_aprobar: "Las inscripciones abren en breve.",
      completa: "Grupo completo: ya están las 8 plazas.",
      cerrada: "Las inscripciones están cerradas.",
    },
    form: {
      titulo: "Apuntar a un niño o niña",
      nino: "Nombre del niño o la niña",
      mayor8: "Tiene 8 años o más.",
      idiomaNino: "¿Habla euskera?",
      idiomaEu: "Sí, entiende y habla euskera",
      idiomaEs: "Solo castellano",
      regalo: "¿Es para regalar?",
      regaloNo: "No, lo apunto yo",
      regaloSi: "Sí, es un regalo",
      adulto: "Tu nombre (madre, padre o tutor)",
      adultoRegalo: "Tu nombre (quien regala)",
      email: "Tu correo",
      mensaje: "Mensaje para el niño o la niña (opcional)",
      mensajeAyuda: "Hasta 400 caracteres.",
      continuar: "Continuar",
      antesDePagar: "Antes de pagar",
      cambiar: "Cambiar los datos",
      cargando: "Un momento…",
      errorGeneral: "Algo ha fallado. Inténtalo de nuevo en un momento.",
      errorEmail: "Escribe un correo válido.",
      errores: {
        nombre_nino: "Escribe el nombre del niño o la niña.",
        nombre_adulto: "Escribe tu nombre.",
        edad: "Las clases son desde los 8 años.",
        idioma_nino: "Elige el idioma.",
        no_abierta: "Las inscripciones aún no están abiertas.",
        pendiente_aprobar: "Las inscripciones abren en breve.",
        completa: "Lo sentimos: el grupo se ha completado mientras rellenabas el formulario.",
        cerrada: "Las inscripciones están cerradas.",
      },
      privacidad: "Política de privacidad",
    },
    gracias: {
      titulo: "Gracias. Ya hay plaza.",
      texto: "El pago se ha recibido. Alain se pondrá en contacto contigo con todo lo que haga falta antes de la primera clase (miércoles 13 de enero).",
      regaloTitulo: "Tu regalo",
      regaloTexto: "Descarga e imprime la tarjeta regalo y la carta mágica.",
      tarjeta: "Tarjeta regalo (PDF)",
      carta: "Carta mágica (PDF)",
      confirmando: "Estamos confirmando el pago. Recarga esta página en unos segundos.",
      recargar: "Recargar",
      volver: "Volver a la página de las clases",
    },
    quedan: (n) => (n === 1 ? "Queda 1 plaza." : `Quedan ${n} plazas.`),
  },
  eu: {
    etiqueta: "Eguberrietako oparia · Niala",
    h1: "Taldeko magia-eskolak online, haurrentzat",
    entradilla: "Lau klase zuzenean Alain Zulaikarekin, mago profesionalarekin: magia arte gisa estimatzen ikasteko, etxetik eta talde txiki batean.",
    puntosClave: ["4 saio online zuzenean, 45 minutu ingurukoak", "Asteazkenetan 18:00etan, urtarrilaren 13tik aurrera", "8 urtetik aurrera · gehienez 8 haur talde bakoitzeko", "Karta-baraja bat eta goma batzuk baino ez dira behar"],
    enfoque: {
      titulo: "Ez da trukuen ikastaro bat",
      parrafos: [
        "Klase hauek ez dira «truku pila bat» ikasteko. Zure seme-alabak magia ezohiko arte gisa estimatzen eta gozatzen ikas dezan dira: ez soilik trukuak eta sekretuak, baita teoria, aurkezpena, antzezpena eta merezi duen errespetua ere.",
        "Horregatik dira zuzeneko klaseak eta ez grabatutako ikastaro bat: zenbat jolas ikasten diren taldearen erritmoaren araberakoa da, eta hor gizakiak irabazten du.",
      ],
    },
    lleva: {
      titulo: "Zer jasotzen den",
      items: [
        "Gutxienez, 4 jolas klasean lasai landuak, atera arte.",
        "Klaseak grabatu eta magia-tailerrak plataformara igotzen dira, ikaslearentzako sarbidearekin (haurrak ateratzen badira, aurpegia lausotzen zaie).",
        "Bonus gisa: tailerretako gainerako jolasetarako sarbidea, maila desberdinetakoak. Klaseak eta plataforma batuta, 14 jolas baino gehiago, beren azalpenekin.",
      ],
      nota: "Gero primeran ateratzea etxean praktikatzearen araberakoa da. Alainek irakasten du; praktika haurrek jartzen dute.",
    },
    cuando: {
      titulo: "Noiz",
      intro: "Lau asteazken 18:00etan, online eta zuzenean, saio bakoitza 45 minutu ingurukoa:",
      nota: "Taldeak 4tik 8 haurrera bitartekoak dira.",
    },
    material: { titulo: "Zer behar da", parrafos: ["Karta-baraja bat eta goma elastiko batzuk. Oraingoz ez dago beste ezer prestatzeko."] },
    idioma: {
      titulo: "Zein hizkuntzatan",
      parrafos: ["Klaseak elebidunak dira taldearen arabera: euskaraz ez dakiten haurrak badaude, gaztelaniaz emango dira. Jende asko apuntatzen bada, bi talde egingo dira."],
    },
    regalo: {
      titulo: "Opari bada",
      parrafos: ["Izena ematean opari bat dela markatu eta zure izena eta mezu bat idatz ditzakezu. Opari-txartel bat dakar inprimatzeko (PDF) eta magia-gutun bat haurrarentzat (PDF), sorpresa osoa izan dadin."],
    },
    quien: {
      titulo: "Nork ematen ditu klaseak",
      parrafos: ["Alain Zulaika (Niala), mago profesionala: 14 urte magia egiten eta 12 urte ikuskizunak ematen."],
    },
    minimo: {
      titulo: "Eta talderik ez bada",
      parrafos: ["Klasea izateko gutxienez 4 haur behar dira. Horra iristen ez bada, dirua osorik itzultzen da."],
    },
    estado: {
      antes: "Izen-emateak abenduaren 12an irekiko dira.",
      pendiente_aprobar: "Izen-emateak laster irekiko dira.",
      completa: "Taldea beteta: 8 plazak hartuta daude.",
      cerrada: "Izen-emateak itxita daude.",
    },
    form: {
      titulo: "Haur bat apuntatu",
      nino: "Haurraren izena",
      mayor8: "8 urte edo gehiago ditu.",
      idiomaNino: "Euskaraz badaki?",
      idiomaEu: "Bai, euskaraz ulertu eta hitz egiten du",
      idiomaEs: "Gaztelaniaz bakarrik",
      regalo: "Opari bat da?",
      regaloNo: "Ez, nik apuntatzen dut",
      regaloSi: "Bai, opari bat da",
      adulto: "Zure izena (ama, aita edo tutorea)",
      adultoRegalo: "Zure izena (oparia egiten duena)",
      email: "Zure posta elektronikoa",
      mensaje: "Mezua haurrarentzat (aukerakoa)",
      mensajeAyuda: "400 karaktere arte.",
      continuar: "Jarraitu",
      antesDePagar: "Ordaindu aurretik",
      cambiar: "Datuak aldatu",
      cargando: "Une bat…",
      errorGeneral: "Zerbait gaizki joan da. Saiatu berriro une batean.",
      errorEmail: "Idatzi baliozko posta elektroniko bat.",
      errores: {
        nombre_nino: "Idatzi haurraren izena.",
        nombre_adulto: "Idatzi zure izena.",
        edad: "Klaseak 8 urtetik aurrerakoak dira.",
        idioma_nino: "Aukeratu hizkuntza.",
        no_abierta: "Izen-emateak ez daude oraindik irekita.",
        pendiente_aprobar: "Izen-emateak laster irekiko dira.",
        completa: "Sentitzen dugu: taldea bete da formularioa betetzen ari zinen bitartean.",
        cerrada: "Izen-emateak itxita daude.",
      },
      privacidad: "Pribatutasun-politika",
    },
    gracias: {
      titulo: "Eskerrik asko. Plaza duzu.",
      texto: "Ordainketa jaso da. Alainek harremanetan jarriko da zurekin behar den guztiarekin lehen klasea baino lehen (urtarrilaren 13an, asteazkena).",
      regaloTitulo: "Zure oparia",
      regaloTexto: "Deskargatu eta inprimatu opari-txartela eta magia-gutuna.",
      tarjeta: "Opari-txartela (PDF)",
      carta: "Magia-gutuna (PDF)",
      confirmando: "Ordainketa berresten ari gara. Birkargatu orri hau segundo batzuk barru.",
      recargar: "Birkargatu",
      volver: "Klaseen orrira itzuli",
    },
    quedan: (n) => (n === 1 ? "Plaza 1 geratzen da." : `${n} plaza geratzen dira.`),
  },
};
