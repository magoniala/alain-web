// Textos de la página de las clases de magia online en grupo (castellano y euskera).
// Reescrita el 10-dic-2026 a partir de la revisión de Alain: marca doble (Niala +
// Alain Zulaika), titular de regalo, beneficios en vez de características, su
// historia de las clases en Bilbao, la frase de la ama de Oihan (permiso del 1-dic),
// el mini-show de la última clase (decidido el 4-dic), el consejo de regalarlo para
// Reyes (decidido el 5-dic) y lo práctico en preguntas frecuentes.
// Lo que depende de números (precio, fechas, plazas) sale de lib/clases-magia-textos.ts.
// El euskera es de Álex y está SIN REPASAR por Alain.

import type { Idioma } from "@/lib/clases-magia-reglas";

/** Vídeo y foto de la página. Vacíos = no se enseñan. */
export const MEDIA = {
  /** Id del Short de YouTube de la alumna de los talleres, en vertical (hay permiso de la familia). */
  videoYoutube: "Tpj8R-o77x0",
  /** Imagen de marca: su mano con el tatuaje entera dentro del círculo (como en su WhatsApp), firma de la portada. */
  foto: "/clases-magia/alain-avatar.jpg",
  /** Foto de Alain dando un taller, niños de espaldas (sección «Quién da las clases»). */
  fotoGrande: "/clases-magia/alain-taller.jpg",
};

interface Seccion {
  titulo: string;
  parrafos: string[];
}

export interface Contenido {
  marcaSub: string;
  etiqueta: string;
  h1: string;
  entradilla: string;
  firma: string;
  datos: { t: string; d: string }[];
  porPlaza: string;
  cta: string;
  notaPreventa: string;
  notaConfirmado: string;
  videoPie: string;
  fotoAlt: string;
  manoAlt: string;
  lleva: { titulo: string; items: { num: string; titulo: string; texto: string }[]; nota: string };
  historia: Seccion;
  cita: { texto: string; traduccion: string; contexto: string };
  pasos: { titulo: string; items: { titulo: string; texto: string }[]; itemsConfirmado: { titulo: string; texto: string }[]; fechas: string };
  quien: Seccion;
  faq: { titulo: string; items: { p: string; r: string[] }[] };
  cierre: { titulo: string; texto: string };
  estado: Record<"antes" | "pendiente_aprobar" | "en_recuento" | "completa" | "cerrada", string>;
  form: {
    titulo: string;
    nino: string;
    ninoAyuda: string;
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
    emailFamilia: string;
    emailFamiliaAyuda: string;
    consentimiento: string;
    continuar: string;
    antesDePagar: string;
    cambiar: string;
    cargando: string;
    errorGeneral: string;
    errorEmail: string;
    errores: Record<string, string>;
    privacidad: string;
  };
  gracias: { titulo: string; texto: string; textoReserva: string; regaloTitulo: string; regaloTexto: string; tarjeta: string; carta: string; confirmando: string; recargar: string; volver: string };
  quedan: (n: number) => string;
}

export const CONTENIDO: Record<Idioma, Contenido> = {
  es: {
    marcaSub: "Alain Zulaika",
    etiqueta: "Clases de magia online · a partir de 8 años",
    h1: "Regala magia estas Navidades",
    entradilla: "Cuatro clases en directo, en un grupo pequeño y desde casa. Aprende secretos para hacer magia de verdad a la familia.",
    firma: "Con Alain Zulaika · Niala, mago profesional",
    datos: [
      { t: "4 clases en directo", d: "de unos 45 minutos" },
      { t: "Miércoles a las 18:00", d: "del 13 de enero al 3 de febrero" },
      { t: "A partir de 8 años", d: "máximo 8 niños por grupo" },
      { t: "Material sencillo", d: "una baraja y cosas que hay en casa" },
    ],
    porPlaza: "por niño o niña · IVA incluido",
    cta: "Reservar plaza",
    notaPreventa: "Preventa hasta el 20 de diciembre. El lunes 21 se confirma el grupo; si no llegamos a 4, se devuelve todo el dinero.",
    notaConfirmado: "Grupo confirmado: las clases se hacen. Inscripciones hasta el 4 de enero o hasta llenar las 8 plazas.",
    videoPie: "Una alumna de mis talleres, con 9 años, haciendo en casa uno de los juegos que aprendió.",
    fotoAlt: "Alain Zulaika, el mago Niala, enseñando magia a un grupo de peques",
    manoAlt: "La mano de Alain, tatuada, con una piedra turquesa",
    lleva: {
      titulo: "Qué se lleva",
      items: [
        { num: "4", titulo: "juegos aprendidos hasta que salgan", texto: "Los trabajamos en clase con calma, con alguien que le mira las manos y le corrige en el momento. Sin prisa por pasar al siguiente." },
        { num: "1", titulo: "mini-show para su familia", texto: "En la última clase monta una secuencia de 2 o 3 juegos para hacérsela en casa a quien quiera. Ahí es donde se nota lo aprendido." },
        { num: "14+", titulo: "juegos para seguir practicando", texto: "Las clases quedan grabadas y, además, tiene los juegos de mis talleres, de distintos niveles, con sus explicaciones. Todo en una plataforma privada para alumnos." },
        { num: "+", titulo: "Desarrollo de habilidades y conocimiento del arte", texto: "Aprender magia potencia especialmente las habilidades sociales, la confianza en uno mismo y el pensamiento abstracto. No nos quedaremos en los trucos, nos iniciaremos en esta disciplina artística en su totalidad. Desde los secretos hasta la puesta en escena." },
      ],
      nota: "Que luego le salgan de lujo depende de que practique en casa. Yo enseño; la práctica la pone él o ella.",
    },
    historia: {
      titulo: "Por qué lo hago así",
      parrafos: [
        "Con 14 años, cada miércoles cogía el tren a Bilbao para ir a Fábrica de Magos, una escuela de magia que había entonces. Hora y media de ida. Éramos un grupito de entre 4 y 10, más el profesor: veíamos juegos, aprendíamos teoría y de una semana a otra practicábamos para volver con algo nuevo.",
        "Siempre nos alargábamos. A esa hora ya no había trenes de vuelta, así que mi padre venía en coche a buscarme y llegábamos tarde a casa. Cada semana.",
        "Hasta entonces había aprendido solo, con libros y YouTube. En aquel grupo aprendí un montón y compartí todavía más.",
        "Allí empezó también algo que sigo agradeciendo: mi amistad con Sergio, hoy uno de mis mejores amigos y compañeros de oficio. Quién sabe si de estas clases salen amistades así.",
        "Eso es lo que quiero para tu peque, pero sin tren y sin coche: un grupo pequeño, un mago que le mira las manos y una semana para practicar entre clase y clase. Desde el salón de casa.",
      ],
    },
    cita: {
      texto: "“Olentzerok magia-zerbait ekarri beharko du.”",
      traduccion: "Olentzero tendrá que traer algo de magia.",
      contexto: "Me lo escribió la ama de Oihan después de mi taller en Mirariak: en casa no paraban de hacer magia. Me di cuenta de que no tenía nada de magia que se pudiera regalar. De ahí salen estas clases.",
    },
    pasos: {
      titulo: "Cómo funciona",
      items: [
        { titulo: "Reservas la plaza", texto: "Del 12 al 20 de diciembre. Si es un regalo, lo marcas y puedes dejarle un mensaje al peque." },
        { titulo: "El 21 de diciembre, confirmación", texto: "Si somos 4 o más, te escribo para confirmarlo y te llegan la tarjeta regalo y la carta mágica para imprimir. Si no llegamos, te devuelvo todo el dinero." },
        { titulo: "En enero, a clase", texto: "Antes del miércoles 13 te mando el enlace para conectarse. Basta con un ordenador, una tablet o un móvil con cámara." },
      ],
      itemsConfirmado: [
        { titulo: "Reservas la plaza", texto: "Hasta el 4 de enero o hasta llenar las 8 plazas. Si es un regalo, lo marcas y puedes dejarle un mensaje al peque." },
        { titulo: "El regalo, al momento", texto: "Al pagar te llegan la tarjeta regalo y la carta mágica para imprimir." },
        { titulo: "En enero, a clase", texto: "Antes del miércoles 13 te mando el enlace para conectarse. Basta con un ordenador, una tablet o un móvil con cámara." },
      ],
      fechas: "Las cuatro clases, a las 18:00:",
    },
    quien: {
      titulo: "Quién da las clases",
      parrafos: [
        "Soy Alain Zulaika. En los escenarios me conocen como Niala. Llevo 14 años haciendo magia y 12 haciendo shows. Empecé con 12 años en un campamento de magia y volví a casa diciendo que quería ser mago.",
        "Hago talleres de magia para peques en festivales y en eventos. Uno de cada cuatro repite siempre que puede, y muchos, dos años después de nuestro último taller, seguían practicando el mismo truco que les enseñé.",
        "Por eso hago estas clases: para que no tengan que esperar dos años, ni a que un mago pase por su pueblo. Aquí pueden aprender magia cada semana.",
      ],
    },
    faq: {
      titulo: "Preguntas frecuentes",
      items: [
        { p: "¿Qué material hace falta?", r: ["Una baraja de cartas y cosas sencillas que suele haber en casa, o que se compran por muy poco en cualquier tienda. Antes de empezar te mando la lista."] },
        { p: "¿En qué idioma son?", r: ["Bilingües según el grupo: si hay peques que no saben euskera, se dan en castellano. Si se apuntan muchos, se harán dos grupos."] },
        { p: "¿Y si no se llega a 4?", r: ["Para que haya clases hacen falta 4. Del 12 al 20 de diciembre es una preventa: se paga y se reserva la plaza. El lunes 21 de diciembre se confirma el grupo. Si somos 4 o más, las clases se hacen, te mando los PDF del regalo y las inscripciones siguen abiertas hasta el 4 de enero (o hasta llenar las 8 plazas). Si no se llega a 4, se devuelve todo el dinero y no hay clases."] },
        { p: "Si es un regalo, ¿cómo funciona?", r: [
          "Al apuntarte marcas que es un regalo y puedes escribir tu nombre y un mensaje. En cuanto se confirma el grupo te llegan por correo una tarjeta regalo y una carta mágica para el peque, en PDF para imprimir. Hasta entonces no hay nada que imprimir, para que nunca regales algo que luego no se haga.",
          "Hasta el lunes 21 no sabremos si hay grupo. Por eso, mi consejo: regálalo para Reyes y ten otro detalle para Olentzero o Papá Noel, por si acaso.",
          "Si el peque tiene correo, puedes dejarlo para mandarle el enlace de las clases: no le escribo hasta enero, para no estropear la sorpresa. Si no, el enlace te llega a ti.",
        ] },
        { p: "¿Se graban las clases?", r: ["Sí. Se graban y se suben a una plataforma privada, solo para los alumnos del grupo, para repasar cuando quieran. No se publican ni se venden en ningún otro sitio sin tapar antes a los menores."] },
        { p: "¿Y si un día no puede conectarse?", r: ["La clase queda grabada y la puede ver después en la plataforma."] },
        { p: "¿Puede apuntarse un adulto?", r: ["Está pensada para peques a partir de 8 años, pero si eres adulto y te apetece aprender magia, escríbeme a contacto@alainzulaika.com y lo hablamos."] },
        { p: "¿Y si quiero desistir?", r: [
          "Tienes 14 días naturales desde el pago para desistir de la compra sin dar ningún motivo. Escribe a contacto@alainzulaika.com diciendo que desistes, con el nombre del niño o la niña y el correo con el que pagaste, y se te devuelve el dinero.",
          "Si ya se ha dado alguna clase cuando desistes, se descuenta la parte proporcional de las clases dadas.",
        ] },
      ],
    },
    cierre: { titulo: "Cuatro miércoles para ver si la magia le atrapa", texto: "Máximo 8 peques por grupo." },
    estado: {
      antes: "Las inscripciones abren el sábado 12 de diciembre.",
      pendiente_aprobar: "Las inscripciones abren en breve.",
      en_recuento: "La preventa ha terminado. El lunes 21 de diciembre se confirma el grupo; si hay grupo, las inscripciones se reabren hasta el 4 de enero.",
      completa: "Grupo completo: ya están las 8 plazas.",
      cerrada: "Las inscripciones están cerradas.",
    },
    form: {
      titulo: "Reserva su plaza",
      nino: "Nombre del niño o la niña",
    ninoAyuda: "Es el que sale en su carta mágica.",
      mayor8: "Tiene 8 años o más.",
      idiomaNino: "¿Habla euskera?",
      idiomaEu: "Sí, entiende y habla euskera",
      idiomaEs: "Solo castellano",
      regalo: "¿Es para regalar?",
      regaloNo: "No, lo apunto yo",
      regaloSi: "Sí, es un regalo",
      adulto: "Tu nombre (madre, padre o tutor)",
      adultoRegalo: "Tu nombre (madre, padre, quien regala)",
      email: "Tu correo",
      mensaje: "Mensaje para el niño o la niña (opcional)",
      mensajeAyuda: "Hasta 400 caracteres.",
      emailFamilia: "Correo del niño o la niña, si tiene (opcional)",
      emailFamiliaAyuda: "Solo para mandarle el enlace de las clases en enero. No le escribimos antes, para no estropear la sorpresa. Si no tiene o no lo sabes, déjalo en blanco: el enlace te lo mando a ti.",
      consentimiento: "Soy la madre, el padre o el tutor legal del niño o la niña (o tengo su permiso, si es un regalo) y autorizo que se grabe su participación en las clases. La grabación es solo para los alumnos del grupo y no se publica ni se vende en ningún otro sitio sin tapar antes a los menores.",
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
        email_familia: "Ese correo de la familia no parece válido.",
        en_recuento: "La preventa ha terminado: el lunes 21 de diciembre se confirma el grupo.",
        consentimiento: "Para apuntarte hace falta autorizar la grabación de las clases.",
        no_abierta: "Las inscripciones aún no están abiertas.",
        pendiente_aprobar: "Las inscripciones abren en breve.",
        completa: "Lo sentimos: el grupo se ha completado mientras rellenabas el formulario.",
        cerrada: "Las inscripciones están cerradas.",
      },
      privacidad: "Política de privacidad",
    },
    gracias: {
      titulo: "Gracias. Ya hay plaza.",
      texto: "El pago se ha recibido y el grupo está confirmado: las clases se hacen. Te hemos mandado un correo con el resumen. Antes de la primera clase (miércoles 13 de enero) te mando el enlace para conectarse.",
      textoReserva: "El pago se ha recibido y tu plaza está reservada. Es una preventa: el lunes 21 de diciembre te escribo para decirte si se confirma el grupo (hacen falta 4). Si no se llega, se te devuelve todo el dinero. Te hemos mandado un correo con el resumen.",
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
    marcaSub: "Alain Zulaika",
    etiqueta: "Magia-eskolak online · 8 urtetik aurrera",
    h1: "Oparitu magia Gabon hauetan",
    entradilla: "Lau klase zuzenean, talde txikian eta etxetik. Ikasi sekretuak familiari benetako magia egiteko.",
    firma: "Alain Zulaikarekin · Niala, mago profesionala",
    datos: [
      { t: "4 klase zuzenean", d: "45 minutu ingurukoak" },
      { t: "Asteazkenetan 18:00etan", d: "urtarrilaren 13tik otsailaren 3ra" },
      { t: "8 urtetik aurrera", d: "gehienez 8 ume talde bakoitzeko" },
      { t: "Material sinplea", d: "karta-baraja bat eta etxean dauden gauzak" },
    ],
    porPlaza: "haur bakoitzeko · BEZ barne",
    cta: "Plaza gorde",
    notaPreventa: "Aurre-salmenta abenduaren 20ra arte. Abenduaren 21ean, astelehenean, taldea berretsiko da; 4ra iristen ez bagara, dirua osorik itzuliko da.",
    notaConfirmado: "Taldea berretsita dago: klaseak egingo dira. Izen-emateak urtarrilaren 4ra arte, edo 8 plazak bete arte.",
    videoPie: "Nire tailerretako ikasle bat, 9 urterekin, etxean ikasitako jolasetako bat egiten.",
    fotoAlt: "Alain Zulaika, Niala magoa, haur talde bati magia irakasten",
    manoAlt: "Alainen eskua, tatuatua, harri turkesa batekin",
    lleva: {
      titulo: "Zer lortuko du",
      items: [
        { num: "4", titulo: "jolas, atera arte landuak", texto: "Klasean lasai lantzen ditugu, eskuei begiratu eta unean bertan zuzentzen dion norbaitekin. Hurrengora pasatzeko presarik gabe." },
        { num: "1", titulo: "ikuskizun txiki bat familiarentzat", texto: "Azken klasean 2 edo 3 jolaseko sekuentzia bat prestatzen du, etxean nahi duenari egiteko. Hor nabaritzen da ikasitakoa." },
        { num: "14+", titulo: "jolas praktikatzen jarraitzeko", texto: "Klaseak grabatuta geratzen dira eta, gainera, nire tailerretako jolasak ditu, maila desberdinetakoak, beren azalpenekin. Dena ikasleentzako plataforma pribatu batean." },
        { num: "+", titulo: "Trebetasunen garapena eta artearen ezagutza", texto: "Magia ikasteak bereziki indartzen ditu gaitasun sozialak, norberarenganako konfiantza eta pentsamendu abstraktua. Ez gara trukuetan geratuko: diziplina artistiko hau osotasunean ezagutuko dugu. Sekretuetatik eszenaratzeraino." },
      ],
      nota: "Gero primeran ateratzea etxean praktikatzearen araberakoa da. Nik irakasten dut; praktika berak jartzen du.",
    },
    historia: {
      titulo: "Zergatik egiten dut horrela",
      parrafos: [
        "14 urterekin, asteazkenero trena hartzen nuen Bilbora, Fábrica de Magos magia-eskolara joateko. Ordu eta erdi joateko. 4 eta 10 lagun arteko taldetxo bat ginen, gehi irakaslea: jolasak ikusten genituen, teoria ikasten genuen eta aste batetik bestera praktikatzen genuen, zerbait berriarekin itzultzeko.",
        "Beti luzatzen ginen. Ordu horretan ez zegoen trenik bueltatzeko, eta aita autoz etortzen zen ni jasotzera; berandu iristen ginen etxera. Astero.",
        "Ordura arte bakarrik ikasten nuen, liburuekin eta YouTuberekin. Eta han ikasi eta hobetu nuen guztiak ez zuen zer ikusirik, magia partekatzen ikasten den arte bat delako.",
        "Han hasi zen eskertzen jarraitzen dudan beste zerbait ere: Sergiorekin dudan adiskidetasuna. Gaur egun nire lagunik onenetako bat eta berarekin Twobascos ikuskizuna sortu dut. Nork daki klase hauetatik ere halako adiskidetasunak sortuko ez diren.",
        "Hori bera nahi dut zure txikiarentzat, baina trenik eta autorik gabe: talde txiki bat, eskuei begiratzen dion mago bat eta klase batetik bestera praktikatzeko behar den denbora. Aste bat, ez gehiago eta ez gutxiago. Etxeko egongelatik.",
      ],
    },
    cita: {
      texto: "“Olentzerok magia-zerbait ekarri beharko du.”",
      traduccion: "Olentzerok zerbait magikoa ekarri beharko du.",
      contexto: "Oihanen amak idatzi zidan, Mirariak-en egin nuen tailerraren ondoren: etxean ez zuten magia egiteari uzten. Konturatu nintzen ez nuela oparitzeko moduko magiarik. Hortik datoz klase hauek.",
    },
    pasos: {
      titulo: "Nola funtzionatzen du",
      items: [
        { titulo: "Plaza gordetzen duzu", texto: "Abenduaren 12tik 20ra. Opari bat bada, markatu eta mezu bat utz diezaiokezu txikiari." },
        { titulo: "Abenduaren 21ean, berrespena", texto: "4 edo gehiago bagara, idatziko dizut berresteko, eta opari-txartela eta magia-gutuna jasoko dituzu inprimatzeko. Iristen ez bagara, dirua osorik itzuliko dizut." },
        { titulo: "Urtarrilean, klasera", texto: "Urtarrilaren 13a baino lehen konektatzeko esteka bidaliko dizut. Kamera duen ordenagailu, tablet edo mugikor bat nahikoa da." },
      ],
      itemsConfirmado: [
        { titulo: "Plaza gordetzen duzu", texto: "Urtarrilaren 4ra arte, edo 8 plazak bete arte. Opari bat bada, markatu eta mezu bat utz diezaiokezu txikiari." },
        { titulo: "Oparia, berehala", texto: "Ordaintzean jasoko dituzu opari-txartela eta magia-gutuna, inprimatzeko." },
        { titulo: "Urtarrilean, klasera", texto: "Urtarrilaren 13a baino lehen konektatzeko esteka bidaliko dizut. Kamera duen ordenagailu, tablet edo mugikor bat nahikoa da." },
      ],
      fechas: "Lau klaseak, 18:00etan:",
    },
    quien: {
      titulo: "Nork ematen ditu klaseak",
      parrafos: [
        "Alain Zulaika naiz. Agertokietan Niala bezala ezagutzen naute. 14 urte daramatzat magia egiten eta 12 ikuskizunak ematen. 12 urterekin hasi nintzen, magia-udaleku batean, eta etxera mago izan nahi nuela esanez itzuli nintzen.",
        "Haurrentzako magia-tailerrak egiten ditut jaialdietan eta ekitaldietan. 4 haurretik 1ek ahal duen bakoitzean errepikatzen du. Eta askok, orain dela bi urteko tailerrean irakatsitako truku bera praktikatzen jarraitzen zuten oraindik.",
        "Horregatik egiten ditut klase hauek: bi urte itxaron beharrik izan ez dezaten, ezta mago bat beren herrira etorri arte ere. Hemen astero ikas dezakete magia.",
      ],
    },
    faq: {
      titulo: "Ohiko galderak",
      items: [
        { p: "Zer material behar da?", r: ["Karta-baraja bat eta etxean egon ohi diren gauza sinpleak, edo edozein dendatan oso merke erosten direnak. Hasi aurretik zerrenda bidaliko dizut."] },
        { p: "Zein hizkuntzatan dira?", r: ["Elebidunak, taldearen arabera: euskaraz ez dakiten txikiak badaude, gaztelaniaz emango dira. Jende asko apuntatzen bada, bi talde egingo dira."] },
        { p: "Eta 4ra iristen ez bagara?", r: ["Klaseak izateko 4 behar dira. Abenduaren 12tik 20ra aurre-salmenta da: ordaindu eta plaza gordetzen da. Abenduaren 21ean, astelehenean, taldea berretsiko da. 4 edo gehiago bagara, klaseak egingo dira, opariaren PDFak bidaliko dizkizut eta izen-emateak urtarrilaren 4ra arte irekita egongo dira (edo 8 plazak bete arte). 4ra iristen ez bada, dirua osorik itzultzen da eta ez dago klaserik."] },
        { p: "Opari bada, nola funtzionatzen du?", r: [
          "Izena ematean opari bat dela markatu eta zure izena eta mezu bat idatz ditzakezu. Taldea berretsi bezain laster, posta elektronikoz jasoko dituzu opari-txartel bat eta magia-gutun bat txikiarentzat, PDFan, inprimatzeko. Ordura arte ez dago ezer inprimatzeko, inoiz egingo ez den ezer oparitu ez dezazun.",
          "Abenduaren 21era arte ez dakigu talderik izango den. Horregatik, nire aholkua: oparitu Errege Magoentzat, eta izan beste opari txiki bat Olentzerorentzat, badaezpada.",
          "Txikiak posta elektronikoa badu, utzi dezakezu klaseen esteka bidaltzeko: urtarrilera arte ez diot idatziko, sorpresa ez apurtzeko. Ez badu, esteka zuri iritsiko zaizu.",
        ] },
        { p: "Klaseak grabatzen dira?", r: ["Bai. Grabatu eta plataforma pribatu batera igotzen dira, taldeko ikasleentzat bakarrik, nahi dutenean errepasatzeko. Ez dira beste inon argitaratzen edo saltzen, adingabeak estali gabe."] },
        { p: "Egun batean ezin badu konektatu?", r: ["Klasea grabatuta geratzen da, eta gero plataforman ikus dezake."] },
        { p: "Heldu batek izena eman dezake?", r: ["8 urtetik gorako txikientzat pentsatuta dago, baina heldua bazara eta magia ikasteko gogoa baduzu, idatzi contacto@alainzulaika.com helbidera eta hitz egingo dugu."] },
        { p: "Atzera egin nahi badut?", r: [
          "Erosketa ordaindu zenetik 14 egun natural dituzu inolako arrazoirik eman gabe atzera egiteko. Idatzi contacto@alainzulaika.com helbidera atzera egiten duzula esanez, haurraren izenarekin eta ordaintzeko erabili zenuen posta elektronikoarekin, eta dirua itzuliko zaizu.",
          "Atzera egiten duzunean klaseren bat ematen bada jada, emandako klaseen zati proportzionala kenduko da.",
        ] },
      ],
    },
    cierre: { titulo: "Lau asteazken, magiak harrapatzen duen ikusteko", texto: "Gehienez 8 txiki talde bakoitzeko." },
    estado: {
      antes: "Izen-emateak abenduaren 12an irekiko dira.",
      pendiente_aprobar: "Izen-emateak laster irekiko dira.",
      en_recuento: "Aurre-salmenta amaitu da. Abenduaren 21ean taldea berretsiko da; talderik badago, izen-emateak urtarrilaren 4ra arte irekiko dira berriro.",
      completa: "Taldea beteta: 8 plazak hartuta daude.",
      cerrada: "Izen-emateak itxita daude.",
    },
    form: {
      titulo: "Gorde bere plaza",
      nino: "Haurraren izena",
    ninoAyuda: "Bere magia-gutunean agertzen den izena da.",
      mayor8: "8 urte edo gehiago ditu.",
      idiomaNino: "Euskaraz badaki?",
      idiomaEu: "Bai, euskaraz ulertu eta hitz egiten du",
      idiomaEs: "Gaztelaniaz bakarrik",
      regalo: "Opari bat da?",
      regaloNo: "Ez, nik apuntatzen dut",
      regaloSi: "Bai, opari bat da",
      adulto: "Zure izena (ama, aita edo tutorea)",
      adultoRegalo: "Zure izena (ama, aita, oparia egiten duena)",
      email: "Zure posta elektronikoa",
      mensaje: "Mezua haurrarentzat (aukerakoa)",
      mensajeAyuda: "400 karaktere arte.",
      emailFamilia: "Haurraren posta elektronikoa, badu (aukerakoa)",
      emailFamiliaAyuda: "Urtarrilean klaseen esteka bidaltzeko bakarrik. Ez diogu lehenago idatziko, sorpresa ez apurtzeko. Ez badu edo ez badakizu, utzi hutsik: esteka zuri bidaliko dizut.",
      consentimiento: "Haurraren ama, aita edo tutore legala naiz (edo haien baimena dut, opari bada) eta klaseetako parte-hartzea grabatzea baimentzen dut. Grabazioa taldeko ikasleentzat bakarrik da eta ez da beste inon argitaratzen edo saltzen, adingabeak estali gabe.",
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
        email_familia: "Familiaren posta elektroniko hori ez dirudi baliozkoa.",
        en_recuento: "Aurre-salmenta amaitu da: abenduaren 21ean taldea berretsiko da.",
        consentimiento: "Izena emateko klaseen grabazioa baimendu behar da.",
        no_abierta: "Izen-emateak ez daude oraindik irekita.",
        pendiente_aprobar: "Izen-emateak laster irekiko dira.",
        completa: "Sentitzen dugu: taldea bete da formularioa betetzen ari zinen bitartean.",
        cerrada: "Izen-emateak itxita daude.",
      },
      privacidad: "Pribatutasun-politika",
    },
    gracias: {
      titulo: "Eskerrik asko. Plaza duzu.",
      texto: "Ordainketa jaso da eta taldea berretsita dago: klaseak egingo dira. Laburpena duen posta elektroniko bat bidali dizugu. Lehen klasea baino lehen (urtarrilaren 13an, asteazkena) konektatzeko esteka bidaliko dizut.",
      textoReserva: "Ordainketa jaso da eta zure plaza gordeta dago. Aurre-salmenta da: abenduaren 21ean idatziko dizut taldea berretsi den esateko (4 behar dira). Iristen ez bada, dirua osorik itzuliko zaizu. Laburpena duen posta elektroniko bat bidali dizugu.",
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
