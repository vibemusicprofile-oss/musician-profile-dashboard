import { MUSICIAN_ROLES, type MusicianRole } from "@/lib/musician-roles"

/** Hasta tres roles en una línea. */
export function roleLabels(roles: MusicianRole[]): string {
  return roles.slice(0, 3).map(id => MUSICIAN_ROLES.find(role => role.id === id)?.label).filter(Boolean).join(" · ")
}
