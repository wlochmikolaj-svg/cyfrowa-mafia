import type { RoleDefinition } from '../types/game'

export const GAME_ROLES: RoleDefinition[] = [
  {
    id: 'impostor',
    name: 'Impostor',
    faction: 'impostor',
    description:
      'Cel: wyeliminować wszystkich graczy tak, aby zostali sami Impostorzy (lub Impostor + jedna inna osoba).',
  },
  {
    id: 'crewmate',
    name: 'Crewmate',
    faction: 'crewmate',
    description:
      'Cel: wyeliminować wszystkich Impostorów oraz neutralnych zabijających (Nosiciela i Terrorystę).',
  },
  {
    id: 'patron',
    name: 'Patron',
    faction: 'neutral',
    description:
      'Losuje podopiecznego i zna jego klasę (ten nie wie, kto jest Patronem). Może nałożyć osłonę lub wysłać jednosłowną wiadomość. Wygrywa, gdy wygra jego podopieczny.',
  },
  {
    id: 'pacyfista',
    name: 'Pacyfista',
    faction: 'neutral',
    description:
      'Wygrywa, jeśli więcej osób zostanie wygłosowanych niż zabitych (nawet po śmierci). Umiejętność blokuje zabijanie w tym dniu, a połowa graczy + 1 wybrana osoba (nie on sam) ma podwójny głos.',
  },
  {
    id: 'podwojny-agent',
    name: 'Podwójny agent',
    faction: 'neutral',
    triggersDoubleAgentRule: true,
    description:
      'Gdy jest w grze: -1 Impostor i +1 Neutralny. Budzi się z Impostorami i widzi ich, ale wygrywa, gdy wszyscy Impostorzy zginą, a on przeżyje. Dobiera na zmianę kartę impostora i wspólną.',
  },
  {
    id: 'blazen',
    name: 'Błazen',
    faction: 'neutral',
    description:
      'Wygrywa, gdy zostanie wygłosowany (Chaotic). Po wygranej dostaje liczbę neutralnych kart równą połowie żyjących graczy, podgląda role i rozdaje je minimum dwóm osobom.',
  },
  {
    id: 'hipnotyzer',
    name: 'Hipnotyzer',
    faction: 'neutral',
    description:
      'Jednorazowo hipnotyzuje wybraną osobę, nakazując jej konkretną czynność na wybranym celu (np. ulecz, głosuj, zabij, broń). Wygrywa, jeśli przetrwa do końca rozgrywki.',
  },
  {
    id: 'nosiciel',
    name: 'Nosiciel',
    faction: 'neutral',
    isKillerNeutral: true,
    description:
      'Może zarazić maks. 2 osoby (dostają kartę osoby zarażonej) i rozkazać im atak (zaraża albo zabija przy limicie). Wygrywa, gdy zostanie sam ze swoimi zarażonymi.',
  },
  {
    id: 'terrorysta',
    name: 'Terrorysta',
    faction: 'neutral',
    isKillerNeutral: true,
    description:
      'Karta jednorazowa — zabija losową osobę (może też siebie). Może poświęcić kartę zabijającą („poświęcam”), by zwiększyć liczbę zabójstw. Wygrywa, gdy poza nim zostanie maks. 1 osoba lub wszyscy zginą od jego karty.',
  },
]

export const NEUTRAL_ROLES = GAME_ROLES.filter((r) => r.faction === 'neutral')

export function getRoleById(roleId: string | null): RoleDefinition | null {
  if (!roleId) return null
  return GAME_ROLES.find((r) => r.id === roleId) ?? null
}