// Cargador para las pruebas con node --test: deja importar lib/*.ts tal cual los usa
// Next (alias «@/», imports sin extensión y JSON). Solo lo importan las pruebas.
import { register } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
register(
  "data:text/javascript," +
    encodeURIComponent(`
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
const RAIZ = ${JSON.stringify(RAIZ)};
export async function resolve(spec, ctx, next) {
  if (spec.startsWith("@/")) spec = pathToFileURL(RAIZ + "/" + spec.slice(2)).href;
  if ((spec.startsWith(".") || spec.startsWith("file:")) && !/\\.(m|c)?(j|t)sx?$|\\.json$/.test(spec)) {
    const base = new URL(spec, ctx.parentURL);
    for (const ext of [".ts", ".tsx", "/index.ts"]) {
      const u = new URL(base.href + ext);
      if (existsSync(fileURLToPath(u))) return next(u.href, ctx);
    }
  }
  if (spec.endsWith(".json")) {
    const r = await next(spec, ctx);
    return { ...r, importAttributes: { ...(r.importAttributes ?? {}), type: "json" } };
  }
  return next(spec, ctx);
}`),
);
