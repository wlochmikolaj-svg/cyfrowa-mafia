import type {
  CardDefinition,
  CardField,
  CardInstance,
  DeckCategory,
  PileMap,
  Player,
  PlayerStatus,
  RectSide,
  RectSideCounts,
} from '../types/game'
import type { MoveInsertTarget } from '../components/table/GameTable'
import {
  computeDefaultRectSideCounts,
  normalizeRectSideCounts,
} from '../components/table/tableUtils'

export const DECK_CATEGORIES: DeckCategory[] = [
  'common',
  'impostor',
  'crewmate',
  'neutral',
  'green',
  'red',
]

export function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export function createDefaultStatus(): PlayerStatus {
  return {
    alive: true,
    muted: false,
    infected: false,
    protectedByPatron: false,
    hypnotized: false,
    doubleVote: false,
  }
}

export function createEmptyPiles(): PileMap {
  return {
    impostor: [],
    crewmate: [],
    neutral: [],
    common: [],
    green: [],
    red: [],
  }
}

export function shuffle<T>(items: T[]): T[] {
  const arr = [...items]
  const buf = new Uint32Array(1)
  for (let i = arr.length - 1; i > 0; i--) {
    crypto.getRandomValues(buf)
    const j = buf[0] % (i + 1)
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

export function buildShuffledDecks(cardsCatalog: CardDefinition[]): PileMap {
  const piles = createEmptyPiles()
  for (const card of cardsCatalog) {
    if (!card.enabled || card.category === 'token') continue
    const qty = Math.max(0, Number(card.copies) || 0)
    for (let i = 0; i < qty; i++) {
      piles[card.category].push({
        instanceId: makeId('ci'),
        cardId: card.id,
        values: {},
        submitted: false,
      })
    }
  }
  for (const cat of DECK_CATEGORIES) {
    piles[cat] = shuffle(piles[cat])
  }
  return piles
}

export function hasAnyCardsInGame(
  deck: PileMap,
  discard: PileMap,
  aside: CardInstance[],
  players: Player[],
): boolean {
  if (aside.length > 0) return true
  for (const cat of DECK_CATEGORIES) {
    if (deck[cat].length > 0 || discard[cat].length > 0) return true
  }
  return players.some((p) => p.hand.length > 0 || p.playedCards.length > 0)
}

export function movePlayerAtTable(params: {
  players: Player[]
  seatCount: number
  mgAtTable: boolean
  rectEndSeats: number
  rectSideCounts?: RectSideCounts
  sourceSeat: number
  target: MoveInsertTarget
}): { players: Player[]; rectSideCounts: RectSideCounts } {
  const {
    players,
    seatCount,
    mgAtTable,
    rectEndSeats,
    rectSideCounts,
    sourceSeat,
    target,
  } = params

  const currentCounts = normalizeRectSideCounts(
    seatCount,
    mgAtTable,
    rectEndSeats,
    rectSideCounts,
  )

  if (target.kind === 'round') {
    const bySeat = new Map(players.map((p) => [p.seatIndex, p]))
    const slots: (Player | null)[] = Array.from(
      { length: seatCount },
      (_, s) => bySeat.get(s) ?? null,
    )
    const [moved] = slots.splice(sourceSeat, 1)
    let insertAt = target.insertBeforeSeat
    if (sourceSeat < insertAt) insertAt -= 1
    insertAt = Math.max(0, Math.min(slots.length, insertAt))
    slots.splice(insertAt, 0, moved ?? null)

    const nextPlayers: Player[] = []
    slots.forEach((p, idx) => {
      if (p) nextPlayers.push({ ...p, seatIndex: idx })
    })
    return {
      players: nextPlayers,
      rectSideCounts: currentCounts,
    }
  }

  const bySeat = new Map(players.map((p) => [p.seatIndex, p]))
  const sideLists: Record<RectSide, (Player | null)[]> = {
    top: [],
    right: [],
    bottom: [],
    left: [],
  }

  let cursor = 0
  let srcSide: RectSide | null = null
  let srcLocalIdx = -1

  for (const side of ['top', 'right', 'bottom', 'left'] as const) {
    for (let i = 0; i < currentCounts[side]; i++) {
      if (cursor === sourceSeat) {
        srcSide = side
        srcLocalIdx = i
      }
      sideLists[side].push(bySeat.get(cursor) ?? null)
      cursor++
    }
  }

  if (!srcSide || srcLocalIdx === -1) {
    return {
      players,
      rectSideCounts: computeDefaultRectSideCounts(seatCount, mgAtTable, rectEndSeats),
    }
  }

  const [moved] = sideLists[srcSide].splice(srcLocalIdx, 1)
  let insertAt = target.insertIndex
  if (srcSide === target.side && srcLocalIdx < insertAt) {
    insertAt -= 1
  }
  insertAt = Math.max(0, Math.min(sideLists[target.side].length, insertAt))
  sideLists[target.side].splice(insertAt, 0, moved ?? null)

  const nextCounts: RectSideCounts = {
    top: sideLists.top.length,
    right: sideLists.right.length,
    bottom: sideLists.bottom.length,
    left: sideLists.left.length,
  }

  const nextPlayers: Player[] = []
  let nextSeatIdx = 0
  for (const side of ['top', 'right', 'bottom', 'left'] as const) {
    for (const p of sideLists[side]) {
      if (p) nextPlayers.push({ ...p, seatIndex: nextSeatIdx })
      nextSeatIdx++
    }
  }

  return { players: nextPlayers, rectSideCounts: nextCounts }
}

export function formatCardFieldValue(
  field: CardField,
  value: string | boolean | undefined,
): string {
  if (field.type === 'checkbox') {
    return value ? 'TAK' : 'NIE'
  }
  return typeof value === 'string' && value.trim() ? value.trim() : '—'
}

export function summarizeCardValues(
  card: CardDefinition | undefined,
  values: Record<string, string | boolean>,
): Array<{ id: string; label: string; value: string; checked?: boolean }> {
  if (!card || card.fields.length === 0) return []
  return card.fields.map((field) => ({
    id: field.id,
    label: field.label,
    value: formatCardFieldValue(field, values[field.id]),
    checked: field.type === 'checkbox' ? Boolean(values[field.id]) : undefined,
  }))
}