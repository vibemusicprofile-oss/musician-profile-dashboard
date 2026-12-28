import type { MetadataRoute } from "next"
import { SITE_NAME } from "@/lib/site"

// Mismo negro que `viewport.themeColor` y que el fondo del ícono: al abrir la
// app instalada no hay un destello de otro color.
const FONDO = "#0a0a0a"
const icono = [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }]

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: SITE_NAME,
    short_name: SITE_NAME,
    description: "La red donde los músicos publican su trabajo y se encuentran.",
    lang: "es",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: FONDO,
    theme_color: FONDO,
    categories: ["music", "social"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Feed", url: "/", icons: icono },
      { name: "Convocatorias", url: "/convocatorias", icons: icono },
      { name: "Mensajes", url: "/perfil/mensajes", icons: icono },
    ],
  }
}
