import { readFileSync, writeFileSync } from "node:fs";

// Sólo la clave publicable del navegador. La autorización vive en Storage y RLS.
const key = process.env.VIBE_SUPABASE_PUBLISHABLE_KEY;
if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key ?? "")) {
  throw new Error(
    "Se necesita la clave publicable de Vibe para preparar la biblioteca",
  );
}
const config = [
  "export const origin = 'https://yiexwdqgaqoqlfqihsfr.supabase.co';",
  `export const publicKey = ${JSON.stringify(key)};`,
  "",
].join("\n");
writeFileSync(new URL("./portada/conexion.js", import.meta.url), config);

// El HTML estático no pasa por Next, así que el nombre de marca se aplica aquí
// con la misma variable del build (`NEXT_PUBLIC_SITE_NAME`, ver lib/site.ts).
// `<meta name="marca">` guarda el nombre vigente: así se puede volver a cambiar.
const nombre = process.env.NEXT_PUBLIC_SITE_NAME?.trim();
if (nombre) {
  const ruta = new URL("./portada/biblioteca.html", import.meta.url);
  const html = readFileSync(ruta, "utf8");
  const actual = html.match(/<meta name="marca" content="([^"]*)"/)?.[1];
  if (!actual) throw new Error('biblioteca.html no tiene <meta name="marca">');
  const escapar = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  if (escapar(nombre) !== actual) writeFileSync(ruta, html.split(actual).join(escapar(nombre)));
}
