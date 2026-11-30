import { dbBlockToBlock, isKnownBlockType, mergePublicacionesEmbeds, type Block } from "@/lib/blocks"
import { buildPressKit, type PressKit } from "@/lib/press-kit"
import type { PerfilPublicoInicial } from "@/lib/supabase-server"

/** Las filas publicadas, convertidas con las mismas funciones que el perfil. */
export function publicBlocks(datos: PerfilPublicoInicial): Block[] {
  const isBand = datos.profile.profileType === "band"
  return mergePublicacionesEmbeds(datos.blockRows
    .filter(row => isKnownBlockType(row.block_type))
    .map(row => dbBlockToBlock(row, { isBand })))
}

export function publicPressKit(datos: PerfilPublicoInicial): PressKit {
  return buildPressKit(datos.profile, publicBlocks(datos))
}
