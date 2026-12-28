import type { ComponentType } from "react"
import {
  AudioLines,
  Box,
  Briefcase,
  CalendarCheck,
  Camera,
  Clapperboard,
  Code2,
  Disc3,
  Drum,
  Feather,
  FileMusic,
  Gem,
  GraduationCap,
  Guitar,
  Headphones,
  Mic,
  Mic2,
  Music4,
  Palette,
  PenLine,
  SlidersHorizontal,
  Speaker,
  User,
  Wand2,
} from "lucide-react"
import type { MusicianRole, RoleFamilyId } from "@/lib/musician-roles"

type Icon = ComponentType<{ className?: string }>

// Única fuente de íconos por rol: el feed y Configuración tenían cada uno su
// mapa, con Productor y Master intercambiados. Productor lleva el diamante
// (Gem) y Master el disco (Disc3).
export const ROLE_ICONS: Record<MusicianRole, Icon> = {
  autores: Feather,
  compositores: Music4,
  arreglistas: FileMusic,
  topliners: PenLine,
  musicos: User,
  cantantes: Mic2,
  instrumentistas: Guitar,
  djs: Headphones,
  productores: Gem,
  beatmakers: Drum,
  grabacion: Mic,
  mezclas: SlidersHorizontal,
  masters: Disc3,
  "sonido-vivo": Speaker,
  directores: Wand2,
  docentes: GraduationCap,
  managers: Briefcase,
  booking: CalendarCheck,
  "diseno-grafico": Palette,
  "foto-video": Camera,
  motion: Clapperboard,
  "xr-3d": Box,
  "web-creativa": Code2,
}

export const ROLE_FAMILY_ICONS: Record<RoleFamilyId, Icon> = {
  "familia-creacion": Feather,
  "familia-interpretacion": Mic2,
  "familia-sonido": AudioLines,
  "familia-direccion": Briefcase,
  "familia-visual": Palette,
}
