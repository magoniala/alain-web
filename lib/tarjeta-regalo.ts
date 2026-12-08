// El regalo de la tarjeta de magia para adultos (QR → /tarjeta).
//
// Solo lo importa app/api/tarjeta/route.ts (servidor): el enlace NO puede
// llegar nunca al HTML ni al JavaScript de la página antes del alta. Sale en
// la respuesta de POST /api/tarjeta cuando el email ya está guardado.
//
// Enlace de YouTube NO LISTADO del vídeo del juego. El método del juego va
// solo dentro del vídeo: ni aquí, ni en la página, ni en ningún mail.
//
// TODO (Alain): falta elegir el regalo. Pega aquí la URL del vídeo no listado
// antes de hacer push. Con la cadena vacía, la página funciona (da de alta en
// la newsletter) pero no enseña ningún regalo.
export const REGALO_URL = "";
