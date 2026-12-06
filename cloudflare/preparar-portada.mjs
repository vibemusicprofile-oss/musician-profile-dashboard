import { writeFileSync } from "node:fs";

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
