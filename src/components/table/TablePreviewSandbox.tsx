import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  Circle,
  Crown,
  Eye,
  Move,
  RectangleHorizontal,
  Users,
} from 'lucide-react'
import type {
  DeviceType,
  Player,
  PublicPlayerView,
  RectSide,
  RectSideCounts,
  RoleDefinition,
  TableType,
} from '../../types/game'
import GameTable, { type MoveInsertTarget } from './GameTable'
import { computeDefaultRectSideCounts } from './tableUtils'

interface TablePreviewSandboxProps {
  initialMode: 'host' | 'player'
  device: DeviceType
  onBack: () => void
}

const DEMO_ROLES: RoleDefinition[] = [
  { id: 'imp-1', name: 'Impostor', faction: 'impostor', description: '' },
  { id: 'crew-1', name: 'Crewmate', faction: 'crewmate', description: '' },
  { id: 'neut-1', name: 'Patron', faction: 'neutral', description: '' },
  { id: 'neut-2', name: 'Podwójny agent', faction: 'neutral', description: '' },
  { id: 'neut-3', name: 'Terrorysta', faction: 'neutral', description: '' },
]

const DEMO_NAMES = [
  'Kasia',
  'Marek',
  'Ola',
  'Tomek',
  'Zuzia',
  'Piotr',
  'Ania',
  'Szymon',
  'Kamil',
  'Marta',
  'Adam',
  'Julia',
  'Filip',
  'Lena',
]

function createDemoPlayer(idNum: number, seatIndex: number): Player {
  const roleId =
    seatIndex < 2
      ? 'imp-1'
      : seatIndex === 2
        ? 'neut-2'
        : seatIndex === 3
          ? 'neut-1'
          : 'crew-1'

  return {
    id: `demo-${idNum}`,
    token: `tok-${idNum}`,
    nickname: DEMO_NAMES[(idNum - 1) % DEMO_NAMES.length],
    seatIndex,
    roleId,
    connected: seatIndex !== 5,
    hand: Array.from({ length: (seatIndex % 3) + 1 }, (_, k) => ({
      instanceId: `inst-${idNum}-${k}`,
      cardId: 'card-demo',
      values: {},
    })),
    playedCards: [],
    status: {
      alive: seatIndex !== 4,
      muted: seatIndex === 1,
      infected: seatIndex === 3,
      protectedByPatron: seatIndex === 6,
      hypnotized: seatIndex === 2,
      doubleVote: seatIndex === 0,
    },
    messages: [],
  }
}

export default function TablePreviewSandbox({
  initialMode,
  device,
  onBack,
}: TablePreviewSandboxProps) {
  const [tableType, setTableType] = useState<TableType>('rectangular')
  const [seatCount, setSeatCount] = useState(8)
  const [mgAtTable, setMgAtTable] = useState(true)
  const [rectEndSeats, setRectEndSeats] = useState(0)
  const [rectSideCounts, setRectSideCounts] = useState<RectSideCounts>(() =>
    computeDefaultRectSideCounts(8, true, 0),
  )
  const [viewMode, setViewMode] = useState<'host' | 'player'>(initialMode)
  const [viewerSeat, setViewerSeat] = useState(0)
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null)
  const [moveMode, setMoveMode] = useState(false)
  const [sourceSeat, setSourceSeat] = useState<number | null>(null)
  const [showImpostors, setShowImpostors] = useState(true)
  const [playersState, setPlayersState] = useState<Player[]>(() =>
    Array.from({ length: 8 }, (_, idx) => createDemoPlayer(idx + 1, idx)),
  )

  const handleSeatCountChange = (nextRaw: number) => {
    const nextCount = Math.max(3, Math.min(14, nextRaw || 8))
    setSeatCount(nextCount)
    setSourceSeat(null)
    setRectSideCounts(computeDefaultRectSideCounts(nextCount, mgAtTable, rectEndSeats))
    setPlayersState((prev) => {
      if (nextCount === prev.length) return prev
      if (nextCount > prev.length) {
        const usedSeats = new Set(prev.map((p) => p.seatIndex))
        const maxId = prev.reduce((max, p) => {
          const num = parseInt(p.id.replace('demo-', ''), 10)
          return Number.isFinite(num) && num > max ? num : max
        }, 0)
        let idCursor = maxId + 1
        const next = [...prev]
        for (let s = 0; s < nextCount; s++) {
          if (!usedSeats.has(s)) {
            next.push(createDemoPlayer(idCursor++, s))
          }
        }
        return next
      }
      return prev
        .slice()
        .sort((a, b) => a.seatIndex - b.seatIndex)
        .slice(0, nextCount)
        .map((p, idx) => ({ ...p, seatIndex: idx }))
    })
  }

  const handleToggleMgAtTable = (checked: boolean) => {
    const nextEnd = checked && rectEndSeats > 1 ? 1 : rectEndSeats
    setMgAtTable(checked)
    setRectEndSeats(nextEnd)
    setRectSideCounts(computeDefaultRectSideCounts(seatCount, checked, nextEnd))
    setSourceSeat(null)
  }

  const handleEndSeatsPreset = (opt: number) => {
    setRectEndSeats(opt)
    setRectSideCounts(computeDefaultRectSideCounts(seatCount, mgAtTable, opt))
    setSourceSeat(null)
  }

  const handleMoveInsert = (target: MoveInsertTarget) => {
    if (sourceSeat === null) return

    if (target.kind === 'round') {
      setPlayersState((prev) => {
        const bySeat = new Map(prev.map((p) => [p.seatIndex, p]))
        const slots: (Player | null)[] = Array.from(
          { length: seatCount },
          (_, s) => bySeat.get(s) ?? null,
        )
        const [moved] = slots.splice(sourceSeat, 1)
        let insertAt = target.insertBeforeSeat
        if (sourceSeat < insertAt) insertAt -= 1
        insertAt = Math.max(0, Math.min(slots.length, insertAt))
        slots.splice(insertAt, 0, moved)

        const nextPlayers: Player[] = []
        slots.forEach((p, idx) => {
          if (p) nextPlayers.push({ ...p, seatIndex: idx })
        })
        return nextPlayers
      })
      setSourceSeat(null)
      return
    }

    // Przenoszenie / wstawianie na stole prostokątnym (pozwala na układ asymetryczny)
    const bySeat = new Map(playersState.map((p) => [p.seatIndex, p]))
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
      for (let i = 0; i < rectSideCounts[side]; i++) {
        if (cursor === sourceSeat) {
          srcSide = side
          srcLocalIdx = i
        }
        sideLists[side].push(bySeat.get(cursor) ?? null)
        cursor++
      }
    }

    if (!srcSide || srcLocalIdx === -1) {
      setSourceSeat(null)
      return
    }

    const [moved] = sideLists[srcSide].splice(srcLocalIdx, 1)
    let insertAt = target.insertIndex
    if (srcSide === target.side && srcLocalIdx < insertAt) {
      insertAt -= 1
    }
    insertAt = Math.max(0, Math.min(sideLists[target.side].length, insertAt))
    sideLists[target.side].splice(insertAt, 0, moved)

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

    setRectSideCounts(nextCounts)
    setPlayersState(nextPlayers)
    setSourceSeat(null)
  }

  const toggleMoveMode = () => {
    setMoveMode((prev) => !prev)
    setSourceSeat(null)
  }

  const sortedPlayers = useMemo(
    () => playersState.slice().sort((a, b) => a.seatIndex - b.seatIndex),
    [playersState],
  )

  const publicPlayers = useMemo<PublicPlayerView[]>(
    () =>
      playersState.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        seatIndex: p.seatIndex,
        alive: p.status.alive,
        connected: p.connected,
        handCount: p.hand.length,
      })),
    [playersState],
  )

  const safeViewerSeat = Math.min(viewerSeat, Math.max(0, seatCount - 1))
  const viewerPlayer = sortedPlayers.find((p) => p.seatIndex === safeViewerSeat)
  const knownImpostorIds = showImpostors
    ? playersState.filter((p) => p.roleId === 'imp-1').map((p) => p.id)
    : []

  const endSeatOptions = mgAtTable ? [0, 1] : [0, 1, 2]

  let hintText =
    viewMode === 'host'
      ? 'Kliknij gracza przy stole, aby go podejrzeć. Użyj „Przenieś”, aby zmienić kolejność lub krawędź.'
      : 'Kliknij dowolnego gracza przy stole, aby obrócić widok na jego perspektywę.'
  let hintTone = 'bg-noir-surface/60 border-noir-border/70 text-muted-rose'

  if (viewMode === 'host' && moveMode) {
    hintTone = 'bg-amber-950/40 border-amber-500/60 text-amber-100'
    hintText =
      sourceSeat === null
        ? 'Tryb przenoszenia: kliknij gracza, którego chcesz usadzić obok kogoś lub na innej krawędzi.'
        : `Wybrano miejsce #${sourceSeat + 1}. Kliknij ikonę „+” w wybranym miejscu na stole (np. na innej krawędzi).`
  }

  return (
    <div className="min-h-screen bg-noir-bg text-parchment p-3 sm:p-4 flex flex-col gap-3">
      {/* Przypięty 2-wierszowy nagłówek o stałej wysokości */}
      <header className="bg-noir-surface border border-noir-border rounded-xl px-3 py-2.5 flex flex-col gap-2">
        {/* Wiersz 1: tytuł i główny przełącznik trybu (stała pozycja) */}
        <div className="flex items-center justify-between gap-3 h-10 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-noir-panel border border-noir-border hover:border-crimson-500 text-xs transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Start
            </button>
            <div className="min-w-0">
              <div className="text-sm font-display font-bold truncate">
                Podgląd stołu (Krok 3)
              </div>
              <div className="text-[11px] text-muted-rose truncate">
                Tryb: {initialMode === 'host' ? 'Host' : 'Gracz'} • Urządzenie:{' '}
                {device === 'mobile' ? 'Telefon' : 'Laptop / Tablet'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-xs shrink-0">
            <button
              type="button"
              onClick={() => {
                setViewMode('host')
                setSourceSeat(null)
              }}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border cursor-pointer ${
                viewMode === 'host'
                  ? 'bg-crimson-700/45 border-crimson-500 text-white font-semibold'
                  : 'bg-noir-panel border-noir-border text-muted-rose hover:text-parchment'
              }`}
            >
              <Crown className="w-3.5 h-3.5" />
              MG
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('player')
                setMoveMode(false)
                setSourceSeat(null)
              }}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border cursor-pointer ${
                viewMode === 'player'
                  ? 'bg-crimson-700/45 border-crimson-500 text-white font-semibold'
                  : 'bg-noir-panel border-noir-border text-muted-rose hover:text-parchment'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Gracz
            </button>
          </div>
        </div>

        {/* Wiersz 2: narzędzia kontekstowe (jedna linia, bez zawijania wysokości) */}
        <div className="border-t border-noir-border/60 pt-2 flex items-center gap-2 text-xs h-10 overflow-x-auto whitespace-nowrap">
          <button
            type="button"
            onClick={() => {
              setTableType('round')
              setSourceSeat(null)
            }}
            title="Polecany np. do rozgrywek online na Discordzie"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border cursor-pointer shrink-0 ${
              tableType === 'round'
                ? 'bg-crimson-600 border-crimson-500 text-white font-semibold'
                : 'bg-noir-panel border-noir-border'
            }`}
          >
            <Circle className="w-3.5 h-3.5" />
            Okrągły / Wirtualny
          </button>
          <button
            type="button"
            onClick={() => {
              setTableType('rectangular')
              setSourceSeat(null)
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border cursor-pointer shrink-0 ${
              tableType === 'rectangular'
                ? 'bg-crimson-600 border-crimson-500 text-white font-semibold'
                : 'bg-noir-panel border-noir-border'
            }`}
          >
            <RectangleHorizontal className="w-3.5 h-3.5" />
            Prostokątny
          </button>

          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-noir-panel border border-noir-border cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={mgAtTable}
              onChange={(e) => handleToggleMgAtTable(e.target.checked)}
              className="accent-crimson-600"
            />
            <span>MG przy stole</span>
          </label>

          <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-noir-panel border border-noir-border shrink-0">
            <span className="text-muted-rose">Miejsc:</span>
            <input
              type="number"
              min={3}
              max={14}
              value={seatCount}
              onChange={(e) => handleSeatCountChange(Number(e.target.value))}
              className="w-10 bg-transparent text-center font-semibold focus:outline-none"
            />
          </label>

          {tableType === 'rectangular' && (
            <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-noir-panel border border-noir-border shrink-0">
              <span className="text-muted-rose mr-0.5">
                {mgAtTable ? 'Naprzeciwko MG:' : 'Krótkie boki:'}
              </span>
              {endSeatOptions.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => handleEndSeatsPreset(opt)}
                  className={`w-6 h-6 rounded text-[11px] font-semibold cursor-pointer ${
                    rectSideCounts.right + rectSideCounts.left === opt
                      ? 'bg-crimson-600 text-white'
                      : 'hover:bg-noir-surface text-muted-rose'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          )}

          {viewMode === 'host' ? (
            <div className="flex items-center gap-1.5 ml-auto shrink-0">
              <button
                type="button"
                onClick={toggleMoveMode}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                  moveMode
                    ? 'bg-amber-600/30 border-amber-400 text-amber-200 font-semibold'
                    : 'bg-noir-panel border-noir-border text-muted-rose hover:text-parchment'
                }`}
              >
                <Move className="w-3.5 h-3.5" />
                Przenieś
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 ml-auto shrink-0">
              <select
                value={safeViewerSeat}
                onChange={(e) => setViewerSeat(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-lg bg-noir-panel border border-noir-border focus:outline-none"
              >
                {sortedPlayers.map((p) => (
                  <option key={p.id} value={p.seatIndex}>
                    Siedzisz jako: {p.nickname} (#{p.seatIndex + 1})
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-noir-panel border border-noir-border cursor-pointer">
                <input
                  type="checkbox"
                  checked={showImpostors}
                  onChange={(e) => setShowImpostors(e.target.checked)}
                  className="accent-crimson-600"
                />
                <Eye className="w-3.5 h-3.5 text-red-400" />
                <span>Impostor</span>
              </label>
            </div>
          )}
        </div>
      </header>

      {/* Zarezerwowany pasek podpowiedzi o stałej wysokości (nic nie skacze) */}
      <div
        className={`h-9 rounded-xl border px-3.5 text-xs flex items-center justify-between gap-3 shrink-0 transition-colors ${hintTone}`}
      >
        <span className="truncate">{hintText}</span>
        {tableType === 'rectangular' && (
          <span className="text-[11px] opacity-80 shrink-0 hidden sm:inline">
            Góra: {rectSideCounts.top} • Prawa: {rectSideCounts.right} • Dół: {rectSideCounts.bottom}
            {!mgAtTable ? ` • Lewa: ${rectSideCounts.left}` : ''}
          </span>
        )}
      </div>

      <main className="flex-1 bg-noir-surface/60 border border-noir-border rounded-2xl p-4 sm:p-6 flex items-center justify-center min-h-[460px]">
        <GameTable
          tableType={tableType}
          seatCount={seatCount}
          viewMode={viewMode}
          mgAtTable={mgAtTable}
          rectEndSeats={rectEndSeats}
          rectSideCounts={rectSideCounts}
          swapSourceSeatIndex={moveMode ? sourceSeat : null}
          sourceLabel="PRZENIEŚ"
          moveSourceSeatIndex={moveMode ? sourceSeat : null}
          onMoveInsert={handleMoveInsert}
          players={playersState}
          roles={DEMO_ROLES}
          selectedPlayerId={selectedPlayerId}
          publicPlayers={publicPlayers}
          viewerSeatIndex={viewMode === 'player' ? safeViewerSeat : null}
          knownImpostorIds={knownImpostorIds}
          compact={device === 'mobile'}
          centerTitle={
            tableType === 'round' ? 'MAFIA • OKRĄGŁY / WIRTUALNY' : 'MAFIA • PROSTOKĄTNY'
          }
          centerSubtitle={
            viewMode === 'host'
              ? mgAtTable
                ? 'Widok Prowadzącego'
                : 'Widok Prowadzącego (MG poza stołem)'
              : `Perspektywa: ${viewerPlayer?.nickname ?? ''}`
          }
          onSeatClick={(seatIdx, playerId) => {
            if (viewMode === 'host') {
              if (moveMode) {
                setSourceSeat((prev) => (prev === seatIdx ? null : seatIdx))
              } else {
                setSelectedPlayerId(playerId)
              }
            } else {
              setViewerSeat(seatIdx)
            }
          }}
        />
      </main>
    </div>
  )
}