import { Fragment, useMemo } from 'react'
import { Plus } from 'lucide-react'
import type {
  Player,
  PublicPlayerView,
  RectSide,
  RectSideCounts,
  RoleDefinition,
  TableType,
} from '../../types/game'
import SeatBadge from './SeatBadge'
import { normalizeRectSideCounts, rotateRectSides, type RectSlot } from './tableUtils'

export type MoveInsertTarget =
  | { kind: 'round'; insertBeforeSeat: number }
  | { kind: 'rect'; side: RectSide; insertIndex: number }

interface GameTableProps {
  tableType: TableType
  seatCount: number
  viewMode: 'host' | 'player'
  /** Czy MG siedzi przy stole (działa dla okrągłego i prostokątnego) */
  mgAtTable?: boolean
  /** Domyślna liczba miejsc na krótkich bokach stołu prostokątnego */
  rectEndSeats?: number
  /** Niestandardowy (np. asymetryczny) rozkład miejsc na krawędziach stołu prostokątnego */
  rectSideCounts?: RectSideCounts
  /** Podświetlenie pierwszego zaznaczonego miejsca w trybie zamiany lub przenoszenia */
  swapSourceSeatIndex?: number | null
  sourceLabel?: string
  /** Gdy ustawione, włącza przyciski "+" do wstawiania gracza obok innych / na inną krawędź */
  moveSourceSeatIndex?: number | null
  onMoveInsert?: (target: MoveInsertTarget) => void
  /** Dla widoku Hosta */
  players?: Player[]
  roles?: RoleDefinition[]
  selectedPlayerId?: string | null
  /** Dla widoku Gracza */
  publicPlayers?: PublicPlayerView[]
  viewerSeatIndex?: number | null
  knownImpostorIds?: string[]
  knownInfectedIds?: string[]
  knownPatronWardId?: string | null
  knownPatronWardProtected?: boolean
  showRelationBadges?: boolean
  /** Wspólne */
  centerTitle?: string
  centerSubtitle?: string
  compact?: boolean
  onSeatClick?: (seatIndex: number, playerId: string | null) => void
}

export default function GameTable({
  tableType,
  seatCount,
  viewMode,
  mgAtTable = true,
  rectEndSeats,
  rectSideCounts,
  swapSourceSeatIndex = null,
  sourceLabel = 'ZAMIEŃ',
  moveSourceSeatIndex = null,
  onMoveInsert,
  players = [],
  roles = [],
  selectedPlayerId = null,
  publicPlayers = [],
  viewerSeatIndex = null,
  knownImpostorIds = [],
  knownInfectedIds = [],
  knownPatronWardId = null,
  knownPatronWardProtected = false,
  showRelationBadges = false,
  centerTitle = 'STÓŁ GRY',
  centerSubtitle,
  compact = false,
  onSeatClick,
}: GameTableProps) {
  const safeSeatCount = Math.max(1, seatCount)
  const showInsertButtons = viewMode === 'host' && moveSourceSeatIndex !== null && Boolean(onMoveInsert)

  const roleMap = useMemo(() => {
    const map = new Map<string, RoleDefinition>()
    for (const r of roles) map.set(r.id, r)
    return map
  }, [roles])

  const hostPlayerBySeat = useMemo(() => {
    const map = new Map<number, Player>()
    for (const p of players) map.set(p.seatIndex, p)
    return map
  }, [players])

  const publicPlayerBySeat = useMemo(() => {
    const map = new Map<number, PublicPlayerView>()
    for (const p of publicPlayers) map.set(p.seatIndex, p)
    return map
  }, [publicPlayers])

  const impostorSet = useMemo(() => new Set(knownImpostorIds), [knownImpostorIds])

  const patronWardSet = useMemo(() => {
    const set = new Set<string>()
    for (const p of players) {
      if (p.roleId === 'patron' && p.patronTargetId) {
        set.add(p.patronTargetId)
      }
    }
    return set
  }, [players])

  const activeSourceSeat = moveSourceSeatIndex ?? swapSourceSeatIndex

  const renderSeat = (seatIdx: number) => {
    const isSource = activeSourceSeat !== null && activeSourceSeat === seatIdx

    if (viewMode === 'host') {
      const p = hostPlayerBySeat.get(seatIdx)
      if (!p) {
        return (
          <SeatBadge
            seatIndex={seatIdx}
            occupied={false}
            viewMode="host"
            compact={compact}
            isSwapSource={isSource}
            sourceLabel={sourceLabel}
            onClick={onSeatClick ? () => onSeatClick(seatIdx, null) : undefined}
          />
        )
      }
      const role = p.roleId ? roleMap.get(p.roleId) : undefined
      const isPatron = p.roleId === 'patron'
      const isWard = patronWardSet.has(p.id)
      const isCarrier = showRelationBadges && p.roleId === 'nosiciel'
      const isInfectedBadge = showRelationBadges && p.status.infected
      return (
        <SeatBadge
          seatIndex={seatIdx}
          nickname={p.nickname}
          occupied
          viewMode="host"
          isSelected={p.id === selectedPlayerId}
          isSwapSource={isSource}
          sourceLabel={sourceLabel}
          isPatron={isPatron}
          isPatronWard={isWard}
          isCarrier={isCarrier}
          isKnownInfected={isInfectedBadge}
          connected={p.connected}
          alive={p.status.alive}
          faction={role?.faction}
          roleName={role?.name}
          handCount={p.hand.length}
          status={p.status}
          compact={compact}
          onClick={onSeatClick ? () => onSeatClick(seatIdx, p.id) : undefined}
        />
      )
    }

    const p = publicPlayerBySeat.get(seatIdx)
    if (!p) {
      return (
        <SeatBadge
          seatIndex={seatIdx}
          occupied={false}
          viewMode="player"
          compact={compact}
        />
      )
    }

    const isSelf = viewerSeatIndex !== null && seatIdx === viewerSeatIndex
    const isKnownImp = !isSelf && impostorSet.has(p.id)
    const isKnownInfected = !isSelf && knownInfectedIds.includes(p.id)
    const isPatronWard = !isSelf && knownPatronWardId === p.id

    return (
      <SeatBadge
        seatIndex={seatIdx}
        nickname={p.nickname}
        occupied
        viewMode="player"
        isSelf={isSelf}
        isKnownImpostor={isKnownImp}
        isKnownInfected={isKnownInfected}
        isPatronWard={isPatronWard}
        isPatronWardProtected={isPatronWard && knownPatronWardProtected}
        connected={p.connected}
        alive={p.alive}
        handCount={p.handCount}
        compact={compact}
        onClick={onSeatClick ? () => onSeatClick(seatIdx, p.id) : undefined}
      />
    )
  }

  // ===== WARIANT 1: STÓŁ OKRĄGŁY / WIRTUALNY =====
  if (tableType === 'round') {
    const radiusPct = compact ? 37 : 39
    const totalSlots = mgAtTable ? safeSeatCount + 1 : safeSeatCount

    const getRoundAngleDeg = (ringSlot: number) => {
      if (viewerSeatIndex !== null) {
        const viewerRingSlot = mgAtTable ? viewerSeatIndex + 1 : viewerSeatIndex
        return 90 + ((ringSlot - viewerRingSlot) / totalSlots) * 360
      }
      if (mgAtTable) {
        // W widoku MG prowadzący siedzi na dole koła (90°), gracze idą zgodnie z ruchem wskazówek zegara
        return 90 + (ringSlot / totalSlots) * 360
      }
      return -90 + (ringSlot / totalSlots) * 360
    }

    const insertPoints = showInsertButtons
      ? Array.from({ length: mgAtTable ? safeSeatCount + 1 : safeSeatCount }, (_, k) => k).filter(
          (insertBeforeSeat) => {
            if (moveSourceSeatIndex === null) return false
            if (mgAtTable) {
              return (
                insertBeforeSeat !== moveSourceSeatIndex &&
                insertBeforeSeat !== moveSourceSeatIndex + 1
              )
            }
            return (
              insertBeforeSeat !== moveSourceSeatIndex &&
              insertBeforeSeat !== (moveSourceSeatIndex + 1) % safeSeatCount
            )
          },
        )
      : []

    return (
      <div className="w-full flex items-center justify-center">
        <div
          className={`relative aspect-square w-full ${
            compact ? 'max-w-[350px]' : 'max-w-[560px]'
          }`}
        >
          {/* Okrągły blat stołu */}
          <div className="absolute inset-[19%] rounded-full border-2 border-crimson-700/80 bg-[radial-gradient(circle_at_center,#3b1119_0%,#1d090d_68%,#120608_100%)] shadow-[inset_0_0_40px_rgba(0,0,0,0.75),0_0_35px_rgba(201,31,55,0.12)] flex flex-col items-center justify-center text-center px-4">
            <div className="text-[10px] uppercase tracking-[0.22em] text-crimson-500/90 font-semibold">
              {centerSubtitle ||
                (mgAtTable ? `${safeSeatCount} graczy + MG` : `${safeSeatCount} miejsc`)}
            </div>
            <div
              className={`font-display font-bold tracking-widest text-parchment/95 mt-1 ${
                compact ? 'text-xs' : 'text-lg'
              }`}
            >
              {centerTitle}
            </div>
          </div>

          {/* Miejsce MG (jeśli siedzi przy stole okrągłym) */}
          {mgAtTable && (() => {
            const rad = (getRoundAngleDeg(0) * Math.PI) / 180
            const xPct = 50 + radiusPct * Math.cos(rad)
            const yPct = 50 + radiusPct * Math.sin(rad)
            return (
              <div
                style={{ left: `${xPct}%`, top: `${yPct}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-10"
              >
                <SeatBadge isMg viewMode={viewMode} compact={compact} />
              </div>
            )
          })()}

          {/* Miejsca graczy */}
          {Array.from({ length: safeSeatCount }, (_, seatIdx) => {
            const ringSlot = mgAtTable ? seatIdx + 1 : seatIdx
            const rad = (getRoundAngleDeg(ringSlot) * Math.PI) / 180
            const xPct = 50 + radiusPct * Math.cos(rad)
            const yPct = 50 + radiusPct * Math.sin(rad)

            return (
              <div
                key={seatIdx}
                style={{ left: `${xPct}%`, top: `${yPct}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-10"
              >
                {renderSeat(seatIdx)}
              </div>
            )
          })}

          {/* Przyciski "+" do wstawiania gracza między miejscami */}
          {insertPoints.map((insertBeforeSeat) => {
            const midSlot = mgAtTable ? insertBeforeSeat + 0.5 : insertBeforeSeat - 0.5
            const rad = (getRoundAngleDeg(midSlot) * Math.PI) / 180
            const xPct = 50 + (radiusPct - 11) * Math.cos(rad)
            const yPct = 50 + (radiusPct - 11) * Math.sin(rad)

            return (
              <button
                key={`ins-${insertBeforeSeat}`}
                type="button"
                title="Wstaw gracza w tym miejscu"
                onClick={() => onMoveInsert?.({ kind: 'round', insertBeforeSeat })}
                style={{ left: `${xPct}%`, top: `${yPct}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full border border-dashed border-amber-400 bg-noir-bg/95 hover:bg-amber-500/35 text-amber-200 flex items-center justify-center shadow-lg transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  // ===== WARIANT 2: STÓŁ PROSTOKĄTNY (poziomy, MG przy lewej krótkiej krawędzi) =====
  const counts = normalizeRectSideCounts(safeSeatCount, mgAtTable, rectEndSeats, rectSideCounts)
  const sides = rotateRectSides(safeSeatCount, viewerSeatIndex, mgAtTable, rectEndSeats, counts)

  // Dla wstawiania wyznaczamy krawędź, na której siedzi przenoszony gracz
  const findSourceOnSide = (sideSlots: RectSlot[]): number => {
    if (moveSourceSeatIndex === null) return -1
    return sideSlots.findIndex(
      (s) => s.kind === 'seat' && s.seatIndex === moveSourceSeatIndex,
    )
  }

  const renderRectEdge = (side: RectSide, sideSlots: RectSlot[]) => {
    const containsMg = sideSlots.some((s) => s.kind === 'mg')
    const seatSlots = sideSlots.filter((s): s is { kind: 'seat'; seatIndex: number } => s.kind === 'seat')
    const sourceLocalIdx = findSourceOnSide(seatSlots)
    const isShortSide = side === 'left' || side === 'right'

    const canInsertOnSide =
      showInsertButtons &&
      !containsMg &&
      (sourceLocalIdx !== -1 || !isShortSide || seatSlots.length < 1)

    const renderInsertPill = (insertIndex: number, key: string) => {
      if (!canInsertOnSide) return null
      if (sourceLocalIdx !== -1 && (insertIndex === sourceLocalIdx || insertIndex === sourceLocalIdx + 1)) {
        return null
      }
      return (
        <button
          key={key}
          type="button"
          title="Przenieś gracza w to miejsce"
          onClick={() => onMoveInsert?.({ kind: 'rect', side, insertIndex })}
          className="w-7 h-7 shrink-0 rounded-full border border-dashed border-amber-400 bg-amber-500/15 hover:bg-amber-500/40 text-amber-200 flex items-center justify-center transition cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      )
    }

    if (seatSlots.length === 0 && !containsMg) {
      if (!canInsertOnSide) return null
      return (
        <button
          type="button"
          onClick={() => onMoveInsert?.({ kind: 'rect', side, insertIndex: 0 })}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-dashed border-amber-400 bg-amber-500/15 hover:bg-amber-500/35 text-amber-200 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Tutaj
        </button>
      )
    }

    return (
      <>
        {sideSlots.map((slot, idx) => {
          if (slot.kind === 'mg') {
            return <SeatBadge key="mg" isMg viewMode={viewMode} compact={compact} />
          }
          return (
            <Fragment key={`seat-${slot.seatIndex}-${idx}`}>
              {renderInsertPill(idx, `before-${side}-${idx}`)}
              <div>{renderSeat(slot.seatIndex)}</div>
            </Fragment>
          )
        })}
        {!containsMg && seatSlots.length > 0 && renderInsertPill(seatSlots.length, `end-${side}`)}
      </>
    )
  }

  const isVerticalLong = sides.left.length > 1 || sides.right.length > 1
  const horizontalEdgeCount = Math.max(sides.top.length, sides.bottom.length, 1)

  const tableMinWidthPx = isVerticalLong
    ? compact
      ? 110
      : 170
    : Math.max(compact ? 190 : 280, horizontalEdgeCount * (compact ? 94 : 134))

  const tableMinHeightPx = isVerticalLong
    ? Math.max(
        compact ? 180 : 260,
        Math.max(sides.left.length, sides.right.length) * (compact ? 58 : 78),
      )
    : compact
      ? 112
      : 158

  return (
    <div className="w-full overflow-x-auto py-3 px-2 flex">
      <div
        className={`mx-auto grid grid-cols-[auto_auto_auto] grid-rows-[auto_auto_auto] items-center justify-items-center ${
          compact ? 'gap-2.5' : 'gap-3.5'
        }`}
      >
        {/* Górny rząd (lewo -> prawo) */}
        <div />
        <div className="flex flex-row flex-nowrap items-center justify-around gap-2 sm:gap-3 w-full px-2 min-h-[34px]">
          {renderRectEdge('top', sides.top)}
        </div>
        <div />

        {/* Lewa kolumna (zgodnie z ruchem wskazówek zegara: dół -> góra) */}
        <div className="flex flex-col-reverse flex-nowrap items-center justify-around gap-2 sm:gap-3 h-full py-1 min-w-[34px]">
          {renderRectEdge('left', sides.left)}
        </div>

        {/* Blat prostokątny */}
        <div
          style={{
            minWidth: `${tableMinWidthPx}px`,
            minHeight: `${tableMinHeightPx}px`,
          }}
          className="rounded-2xl border-2 border-crimson-700/80 bg-[radial-gradient(ellipse_at_center,#3b1119_0%,#1d090d_72%,#120608_100%)] shadow-[inset_0_0_40px_rgba(0,0,0,0.75),0_0_30px_rgba(201,31,55,0.12)] flex flex-col items-center justify-center text-center px-6 py-5"
        >
          <div className="text-[10px] uppercase tracking-[0.22em] text-crimson-500/90 font-semibold">
            {centerSubtitle || (mgAtTable ? `${safeSeatCount} graczy + MG` : `${safeSeatCount} graczy`)}
          </div>
          <div
            className={`font-display font-bold tracking-widest text-parchment/95 mt-1 whitespace-nowrap ${
              compact ? 'text-xs' : 'text-lg'
            }`}
          >
            {centerTitle}
          </div>
        </div>

        {/* Prawa kolumna (góra -> dół) */}
        <div className="flex flex-col flex-nowrap items-center justify-around gap-2 sm:gap-3 h-full py-1 min-w-[34px]">
          {renderRectEdge('right', sides.right)}
        </div>

        {/* Dolny rząd (prawo -> lewo) */}
        <div />
        <div className="flex flex-row-reverse flex-nowrap items-center justify-around gap-2 sm:gap-3 w-full px-2 min-h-[34px]">
          {renderRectEdge('bottom', sides.bottom)}
        </div>
        <div />
      </div>
    </div>
  )
}