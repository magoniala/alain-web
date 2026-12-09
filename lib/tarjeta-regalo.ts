// El regalo de la tarjeta de magia para adultos (QR → /tarjeta).
//
// Solo lo importa app/api/tarjeta/route.ts (servidor): el enlace NO puede
// llegar nunca al HTML ni al JavaScript de la página antes del alta. Sale en
// la respuesta de POST /api/tarjeta cuando el email ya está guardado.
//
// Enlaces de YouTube NO LISTADO del vídeo del juego, uno por idioma (el que
// elige quien rellena la página: selector ES/EU). El método del juego va solo
// dentro del vídeo: ni aquí, ni en la página, ni en ningún mail.
//
// Regalo: «La goma atraviesa el pulgar» (decidido el 9-dic-2026: es el que
// mejor se aprende en un adulto y dura menos de 3 minutos). Con una cadena
// vacía, la página funciona (da de alta en la newsletter) pero no enseña
// ningún regalo en ese idioma.
import type { IdiomaTarjeta } from "./tarjeta";

export const REGALO_URL: Record<IdiomaTarjeta, string> = {
  es: "https://www.youtube.com/watch?v=HPUdl75LhBc",
  eu: "https://www.youtube.com/watch?v=jb8qNfV5KPY",
};
