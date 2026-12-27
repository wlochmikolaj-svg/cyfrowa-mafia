import type { Faction, RectSideCounts } from '../../types/game'

export interface FactionMeta {
  label: string
  shortLabel: string
  dotClass: string
  borderClass: string
  textClass: string
}

export const FACTION_META: Record<Faction, FactionMeta> = {
  impostor: {
    label: 'Impostor',
    shortLabel: 'IMP',
    dotClass: 'bg-red-500',
    borderClass: 'border-red-500/80',
    textClass: 'text-red-300',
  },
  crewmate: {
    label: 'Crewmate',
    shortLabel: 'CREW',
    dotClass: 'bg-sky-400',
    borderClass: 'border-sky-400/75',
    textClass: 'text-sky-300',
  },
  neutral: {
    label: 'Neutralny',
    shortLabel: 'NEUT',
    dotClass: 'bg-amber-400',
    borderClass: 'border-amber-400/80',
    textClass: 'text-amber-300',
  },
}

export type RectSlot = { kind: 'mg' } | { kind: 'seat'; seatIndex: number }

export interface RectSides {
  top: RectSlot[]
  right: RectSlot[]
  bottom: RectSlot[]
  left: RectSlot[]
}

/**
 * Domyślny, symetryczny podział miejsc na krawędzie stołu prostokątnego.
 * - Gdy `mgAtTable = true`: MG jest na lewej (krótkiej) krawędzi, po prawej 0–1 osoba.
 * - Gdy `mgAtTable = false`: na krótkich krawędziach 0–2 osoby (najpierw prawa, potem lewa).
 */
export function computeDefaultRectSideCounts(
  seatCount: number,
  mgAtTable = true,
  rectEndSeats?: number,
): RectSideCounts {
  const n = Math.max(0, seatCount)
  const maxEnd = mgAtTable ? Math.min(1, n) : Math.min(2, n)
  const defaultEnd = n % 2 === 1 ? Math.min(1, maxEnd) : 0
  const effectiveEnd =
    rectEndSeats === undefined
      ? defaultEnd
      : Math.max(0, Math.min(maxEnd, rectEndSeats))

  const right = effectiveEnd >= 1 ? 1 : 0
  const left = !mgAtTable && effectiveEnd >= 2 ? 1 : 0
  const remaining = Math.max(0, n - right - left)

  return {
    top: Math.ceil(remaining / 2),
    right,
    bottom: Math.floor(remaining / 2),
    left,
  }
}

/**
 * Upewnia się, że przekazane liczby miejsc na krawędziach sumują się dokładnie do `seatCount`.
 */
export function normalizeRectSideCounts(
  seatCount: number,
  mgAtTable: boolean,
  rectEndSeats?: number,
  customCounts?: RectSideCounts,
): RectSideCounts {
  if (!customCounts) {
    return computeDefaultRectSideCounts(seatCount, mgAtTable, rectEndSeats)
  }

  const total = Math.max(0, seatCount)
  const counts: RectSideCounts = {
    top: Math.max(0, customCounts.top),
    right: Math.max(0, Math.min(1, customCounts.right)),
    bottom: Math.max(0, customCounts.bottom),
    left: mgAtTable ? 0 : Math.max(0, Math.min(1, customCounts.left)),
  }

  const sum = counts.top + counts.right + counts.bottom + counts.left
  if (sum !== total) {
    return computeDefaultRectSideCounts(total, mgAtTable, rectEndSeats)
  }
  return counts
}

/**
 * Bazowy układ poziomego stołu prostokątnego (indeksy zgodnie z ruchem wskazówek zegara):
 * top (lewo->prawo) -> right (góra->dół) -> bottom (prawo->lewo) -> left (dół->góra).
 */
export function computeBaseRectSides(
  seatCount: number,
  mgAtTable = true,
  rectEndSeats?: number,
  customCounts?: RectSideCounts,
): RectSides {
  const counts = normalizeRectSideCounts(seatCount, mgAtTable, rectEndSeats, customCounts)

  const top: RectSlot[] = []
  const right: RectSlot[] = []
  const bottom: RectSlot[] = []
  const left: RectSlot[] = mgAtTable ? [{ kind: 'mg' }] : []

  let cursor = 0
  for (let i = 0; i < counts.top; i++) {
    top.push({ kind: 'seat', seatIndex: cursor++ })
  }
  for (let i = 0; i < counts.right; i++) {
    right.push({ kind: 'seat', seatIndex: cursor++ })
  }
  for (let i = 0; i < counts.bottom; i++) {
    bottom.push({ kind: 'seat', seatIndex: cursor++ })
  }
  for (let i = 0; i < counts.left; i++) {
    left.push({ kind: 'seat', seatIndex: cursor++ })
  }

  return { top, right, bottom, left }
}

/**
 * Obraca boki stołu prostokątnego tak, aby bok z miejscem `viewerSeatIndex`
 * znalazł się na dolnej krawędzi (`bottom`), z zachowaniem sąsiedztwa.
 */
export function rotateRectSides(
  seatCount: number,
  viewerSeatIndex: number | null,
  mgAtTable = true,
  rectEndSeats?: number,
  customCounts?: RectSideCounts,
): RectSides {
  const base = computeBaseRectSides(seatCount, mgAtTable, rectEndSeats, customCounts)
  if (viewerSeatIndex === null) return base

  const ring: RectSlot[][] = [base.top, base.right, base.bottom, base.left]
  const viewerSideIdx = ring.findIndex((side) =>
    side.some((slot) => slot.kind === 'seat' && slot.seatIndex === viewerSeatIndex),
  )

  // Gracze na krótkich krawędziach (np. naprzeciwko MG) mają widok poziomy identyczny jak u MG
  if (
    viewerSideIdx === -1 ||
    viewerSideIdx === 1 ||
    viewerSideIdx === 2 ||
    viewerSideIdx === 3
  ) {
    return base
  }

  const shift = (viewerSideIdx - 2 + 4) % 4
  return {
    top: ring[shift % 4],
    right: ring[(shift + 1) % 4],
    bottom: ring[(shift + 2) % 4],
    left: ring[(shift + 3) % 4],
  }
}