import { useMemo, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Circle,
  Copy,
  Crown,
  Eraser,
  Link2,
  Loader2,
  Move,
  Play,
  RectangleHorizontal,
  RefreshCw,
  Trash2,
  UserCheck,
  Wifi,
  WifiOff,
} from 'lucide-react'
import type { GameState, Player, RectSideCounts, TableType } from '../../types/game'
import { GAME_ROLES, NEUTRAL_ROLES, getRoleById } from '../../data/roles'
import { FACTION_META } from '../table/tableUtils'
import GameTable, { type MoveInsertTarget } from '../table/GameTable'
import { buildJoinUrl, type HostNetStatus } from '../../network/peerService'

interface HostSetupProps {
  gameState: GameState
  roomCode: string
  hostStatus: HostNetStatus
  hostInfo: string
  savedResumeInfo?: { roomCode: string; playerCount: number; phase: string } | null
  onResumeSaved?: () => void
  onDiscardSaved?: () => void
  onRegenerateRoom: () => void
  onBackToStart: () => void
  onChangeTableType: (type: TableType) => void
  onChangeMgAtTable: (checked: boolean) => void
  onChangeSeatCount: (count: number) => void
  onChangeEndSeatsPreset: (opt: number) => void
  onMoveInsert: (sourceSeat: number, target: MoveInsertTarget) => void
  onRemovePlayer: (playerId: string) => void
  onAssignRolesMap: (assignments: Record<string, string | null>) => void
  onStartGame: () => void
  rectSideCounts: RectSideCounts
  cardsEnabledCount: number
}

interface NeutralSlot {
  playerId: string
  roleId: string
}

function syncStringSlots(prev: string[], nextLen: number): string[] {
  if (nextLen <= prev.length) return prev.slice(0, nextLen)
  return [...prev, ...Array<string>(nextLen - prev.length).fill('')]
}

function syncNeutralSlots(prev: NeutralSlot[], nextLen: number): NeutralSlot[] {
  if (nextLen <= prev.length) return prev.slice(0, nextLen)
  const defaultRoleId = NEUTRAL_ROLES[0]?.id ?? 'patron'
  return [
    ...prev,
    ...Array.from({ length: nextLen - prev.length }, () => ({
      playerId: '',
      roleId: defaultRoleId,
    })),
  ]
}

function buildInitialSlots(players: Player[]) {
  const sorted = players.slice().sort((a, b) => a.seatIndex - b.seatIndex)
  const imps: string[] = []
  const crews: string[] = []
  const neutrals: NeutralSlot[] = []

  for (const p of sorted) {
    const role = getRoleById(p.roleId)
    if (!role) continue
    if (role.faction === 'impostor') imps.push(p.id)
    else if (role.faction === 'crewmate') crews.push(p.id)
    else if (role.faction === 'neutral') neutrals.push({ playerId: p.id, roleId: role.id })
  }

  const hasAny = imps.length > 0 || crews.length > 0 || neutrals.length > 0
  if (!hasAny) {
    return {
      impostorCount: 3,
      crewmateCount: 3,
      neutralCount: 2,
      impostorSlots: ['', '', ''],
      crewmateSlots: ['', '', ''],
      neutralSlots: [
        { playerId: '', roleId: NEUTRAL_ROLES[0]?.id ?? 'patron' },
        { playerId: '', roleId: NEUTRAL_ROLES[1]?.id ?? 'pacyfista' },
      ],
    }
  }

  return {
    impostorCount: imps.length,
    crewmateCount: crews.length,
    neutralCount: neutrals.length,
    impostorSlots: imps,
    crewmateSlots: crews,
    neutralSlots: neutrals,
  }
}

export default function HostSetup({
  gameState,
  roomCode,
  hostStatus,
  hostInfo,
  savedResumeInfo,
  onResumeSaved,
  onDiscardSaved,
  onRegenerateRoom,
  onBackToStart,
  onChangeTableType,
  onChangeMgAtTable,
  onChangeSeatCount,
  onChangeEndSeatsPreset,
  onMoveInsert,
  onRemovePlayer,
  onAssignRolesMap,
  onStartGame,
  rectSideCounts,
  cardsEnabledCount,
}: HostSetupProps) {
  const [copiedKey, setCopiedKey] = useState<'code' | 'link' | null>(null)
  const [moveMode, setMoveMode] = useState(false)
  const [sourceSeat, setSourceSeat] = useState<number | null>(null)

  const initialSlots = useMemo(() => buildInitialSlots(gameState.players), [])
  const [impostorCount, setImpostorCount] = useState(initialSlots.impostorCount)
  const [crewmateCount, setCrewmateCount] = useState(initialSlots.crewmateCount)
  const [neutralCount, setNeutralCount] = useState(initialSlots.neutralCount)
  const [impostorSlots, setImpostorSlots] = useState<string[]>(initialSlots.impostorSlots)
  const [crewmateSlots, setCrewmateSlots] = useState<string[]>(initialSlots.crewmateSlots)
  const [neutralSlots, setNeutralSlots] = useState<NeutralSlot[]>(initialSlots.neutralSlots)
  const [doubleAgentAdjusted, setDoubleAgentAdjusted] = useState(false)
  const [appliedFlash, setAppliedFlash] = useState(false)

  const sortedPlayers = useMemo(
    () => gameState.players.slice().sort((a, b) => a.seatIndex - b.seatIndex),
    [gameState.players],
  )

  const validPlayerIds = useMemo(
    () => new Set(gameState.players.map((p) => p.id)),
    [gameState.players],
  )

  const playerUsageCount = useMemo(() => {
    const counts = new Map<string, number>()
    const add = (id: string) => {
      if (!id || !validPlayerIds.has(id)) return
      counts.set(id, (counts.get(id) ?? 0) + 1)
    }
    impostorSlots.forEach(add)
    crewmateSlots.forEach(add)
    neutralSlots.forEach((s) => add(s.playerId))
    return counts
  }, [impostorSlots, crewmateSlots, neutralSlots, validPlayerIds])

  const duplicateNames = useMemo(
    () =>
      sortedPlayers
        .filter((p) => (playerUsageCount.get(p.id) ?? 0) > 1)
        .map((p) => p.nickname),
    [sortedPlayers, playerUsageCount],
  )

  const unassignedPlayersCount = useMemo(
    () => sortedPlayers.filter((p) => (playerUsageCount.get(p.id) ?? 0) === 0).length,
    [sortedPlayers, playerUsageCount],
  )

  const joinUrl = roomCode ? buildJoinUrl(roomCode) : ''
  const poolTotal = impostorCount + crewmateCount + neutralCount
  const hasDoubleAgentInSlots = neutralSlots.some((s) => s.roleId === 'podwojny-agent')
  const showDoubleAgentAlert = hasDoubleAgentInSlots && !doubleAgentAdjusted
  const endSeatOptions = gameState.mgAtTable ? [0, 1] : [0, 1, 2]
  const belowMinimum = impostorCount < 2 || neutralCount < 1 || crewmateCount < 2

  const handleCopy = async (text: string, key: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      window.setTimeout(() => setCopiedKey(null), 1500)
    } catch {
      // ignoruj
    }
  }

  const updateImpostorCount = (raw: number) => {
    const next = Math.max(0, Math.min(10, raw || 0))
    setImpostorCount(next)
    setImpostorSlots((prev) => syncStringSlots(prev, next))
  }

  const updateCrewmateCount = (raw: number) => {
    const next = Math.max(0, Math.min(12, raw || 0))
    setCrewmateCount(next)
    setCrewmateSlots((prev) => syncStringSlots(prev, next))
  }

  const updateNeutralCount = (raw: number) => {
    const next = Math.max(0, Math.min(10, raw || 0))
    setNeutralCount(next)
    setNeutralSlots((prev) => syncNeutralSlots(prev, next))
  }

  const handleApplyDoubleAgentRule = () => {
    // Odejmij 1 Impostora (najpierw puste pole, jeśli istnieje)
    if (impostorCount > 0) {
      const nextImps = [...impostorSlots]
      const emptyIdx = nextImps.findIndex((id) => !id)
      if (emptyIdx !== -1) nextImps.splice(emptyIdx, 1)
      else nextImps.pop()
      setImpostorSlots(nextImps)
      setImpostorCount(nextImps.length)
    }

    // Dodaj 1 Neutralnego z domyślnie niewykorzystaną klasą
    const usedIds = new Set(neutralSlots.map((s) => s.roleId))
    const nextUnused = NEUTRAL_ROLES.find((r) => !usedIds.has(r.id)) ?? NEUTRAL_ROLES[0]
    setNeutralSlots((prev) => [
      ...prev,
      { playerId: '', roleId: nextUnused?.id ?? 'patron' },
    ])
    setNeutralCount((c) => c + 1)
    setDoubleAgentAdjusted(true)
  }

  const handleClearManualSlots = () => {
    setImpostorSlots(Array<string>(impostorCount).fill(''))
    setCrewmateSlots(Array<string>(crewmateCount).fill(''))
    setNeutralSlots((prev) => prev.map((s) => ({ ...s, playerId: '' })))
    setDoubleAgentAdjusted(false)
  }

  const handlePullFromCurrentRoles = () => {
    const synced = buildInitialSlots(gameState.players)
    setImpostorCount(synced.impostorCount)
    setCrewmateCount(synced.crewmateCount)
    setNeutralCount(synced.neutralCount)
    setImpostorSlots(synced.impostorSlots)
    setCrewmateSlots(synced.crewmateSlots)
    setNeutralSlots(synced.neutralSlots)
    setDoubleAgentAdjusted(false)
  }

  const handleApplyAssignments = () => {
    if (duplicateNames.length > 0) return
    const assignments: Record<string, string | null> = {}
    for (const p of sortedPlayers) {
      assignments[p.id] = null
    }
    for (const playerId of impostorSlots) {
      if (playerId && validPlayerIds.has(playerId)) {
        assignments[playerId] = 'impostor'
      }
    }
    for (const playerId of crewmateSlots) {
      if (playerId && validPlayerIds.has(playerId)) {
        assignments[playerId] = 'crewmate'
      }
    }
    for (const slot of neutralSlots) {
      if (slot.playerId && validPlayerIds.has(slot.playerId)) {
        assignments[slot.playerId] = slot.roleId || null
      }
    }
    onAssignRolesMap(assignments)
    setAppliedFlash(true)
    window.setTimeout(() => setAppliedFlash(false), 1800)
  }

  const handleManualRole = (player: Player, roleId: string) => {
    onAssignRolesMap({ [player.id]: roleId || null })
  }

  const renderPlayerOptions = (currentSelectedId: string) => (
    <>
      <option value="">(wybierz gracza)</option>
      {sortedPlayers.map((p) => {
        const count = playerUsageCount.get(p.id) ?? 0
        const usedElsewhere = count > 0 && p.id !== currentSelectedId
        return (
          <option key={p.id} value={p.id}>
            #{p.seatIndex + 1} {p.nickname}
            {usedElsewhere ? ' (przypisany)' : ''}
          </option>
        )
      })}
    </>
  )

  const statusPillClass =
    hostStatus === 'open'
      ? 'border-emerald-600/70 bg-emerald-950/60 text-emerald-200'
      : hostStatus === 'connecting'
        ? 'border-amber-500/70 bg-amber-950/60 text-amber-200'
        : 'border-red-500/70 bg-red-950/60 text-red-200'

  return (
    <div className="min-h-screen bg-noir-bg text-parchment p-3 sm:p-4 flex flex-col gap-3">
      {/* Stały nagłówek */}
      <header className="bg-noir-surface border border-noir-border rounded-xl px-3 py-2.5 flex items-center justify-between gap-3 h-14 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToStart}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-noir-panel border border-noir-border hover:border-crimson-500 text-xs cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Start
          </button>
          <div className="min-w-0">
            <div className="text-sm font-display font-bold truncate flex items-center gap-1.5">
              <Crown className="w-4 h-4 text-crimson-500 shrink-0" />
              Konfiguracja pokoju (Lobby)
            </div>
            <div className="text-[11px] text-muted-rose truncate">{hostInfo}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs ${statusPillClass}`}
          >
            {hostStatus === 'connecting' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {hostStatus === 'open' && <Wifi className="w-3.5 h-3.5" />}
            {(hostStatus === 'idle' || hostStatus === 'error') && (
              <WifiOff className="w-3.5 h-3.5" />
            )}
            <span>{roomCode || 'Pokój'}</span>
          </div>

          <button
            type="button"
            onClick={onStartGame}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-crimson-600 hover:bg-crimson-500 text-white font-display font-bold tracking-wider text-xs cursor-pointer shadow-lg"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Rozpocznij grę
          </button>
        </div>
      </header>

      {/* Banner odzyskiwania zapisanej sesji */}
      {savedResumeInfo && onResumeSaved && onDiscardSaved && (
        <div className="bg-amber-950/50 border border-amber-500/70 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-amber-100">
            Wykryto zapisaną sesję z pokoju <strong>{savedResumeInfo.roomCode}</strong> (
            {savedResumeInfo.playerCount} graczy, etap:{' '}
            {savedResumeInfo.phase === 'playing'
              ? 'Rozgrywka'
              : savedResumeInfo.phase === 'finished'
                ? 'Podsumowanie'
                : 'Lobby'}
            ). Chcesz ją wznowić?
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onResumeSaved}
              className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-noir-bg font-bold cursor-pointer"
            >
              Wznów sesję
            </button>
            <button
              type="button"
              onClick={onDiscardSaved}
              className="px-3 py-1 rounded-lg bg-noir-panel border border-noir-border hover:border-red-400 text-muted-rose cursor-pointer"
            >
              Nowy pokój
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 grid grid-cols-1 xl:grid-cols-[320px_minmax(0,1fr)_390px] gap-3 min-h-0">
        {/* LEWA KOLUMNA: kod QR i gracze */}
        <aside className="bg-noir-surface border border-noir-border rounded-2xl p-3.5 flex flex-col gap-3">
          <div className="bg-noir-panel border border-noir-border rounded-xl p-3.5 text-center space-y-2.5">
            <div className="text-[11px] uppercase tracking-[0.2em] text-muted-rose">
              Kod pokoju dla graczy
            </div>
            <div className="text-3xl font-display font-extrabold tracking-[0.25em] text-crimson-glow">
              {roomCode || '....'}
            </div>
            {joinUrl && (
              <div className="flex justify-center">
                <div className="bg-white p-2 rounded-xl shadow">
                  <QRCodeSVG value={joinUrl} size={118} />
                </div>
              </div>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!roomCode}
                onClick={() => void handleCopy(roomCode, 'code')}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-noir-surface border border-noir-border hover:border-crimson-500 text-[11px] cursor-pointer disabled:opacity-40"
              >
                {copiedKey === 'code' ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                {copiedKey === 'code' ? 'Skopiowano' : 'Kopiuj kod'}
              </button>
              <button
                type="button"
                disabled={!joinUrl}
                onClick={() => void handleCopy(joinUrl, 'link')}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-noir-surface border border-noir-border hover:border-crimson-500 text-[11px] cursor-pointer disabled:opacity-40"
              >
                {copiedKey === 'link' ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Link2 className="w-3 h-3" />
                )}
                {copiedKey === 'link' ? 'Skopiowano' : 'Kopiuj link'}
              </button>
            </div>
            <button
              type="button"
              onClick={onRegenerateRoom}
              className="w-full inline-flex items-center justify-center gap-1.5 px-2 py-1 rounded-lg border border-noir-border hover:border-crimson-600 text-[11px] text-muted-rose hover:text-parchment cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Nowy kod pokoju
            </button>
          </div>

          <div className="flex-1 flex flex-col min-h-0 space-y-2">
            <div className="text-xs uppercase tracking-wider text-muted-rose flex items-center justify-between">
              <span>Gracze ({sortedPlayers.length})</span>
              <span className="text-[10px] normal-case text-parchment/70">
                Aktywne karty: {cardsEnabledCount}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 max-h-[300px] xl:max-h-none">
              {sortedPlayers.length === 0 ? (
                <div className="text-xs text-muted-rose/80 text-center py-6 bg-noir-panel/50 rounded-xl border border-dashed border-noir-border px-3">
                  Gracze wpisują kod pokoju lub skanują QR i wybierają swój pseudonim.
                </div>
              ) : (
                sortedPlayers.map((p) => {
                  const role = getRoleById(p.roleId)
                  return (
                    <div
                      key={p.id}
                      className="p-2 rounded-lg bg-noir-panel border border-noir-border flex items-center gap-2 text-xs"
                    >
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          p.connected ? 'bg-emerald-400' : 'bg-red-500'
                        }`}
                        title={p.connected ? 'Online' : 'Rozłączony'}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold truncate">
                          #{p.seatIndex + 1} {p.nickname}
                        </div>
                        <select
                          value={p.roleId ?? ''}
                          onChange={(e) => handleManualRole(p, e.target.value)}
                          className={`mt-1 w-full px-1.5 py-0.5 rounded bg-noir-surface border border-noir-border text-[11px] focus:outline-none ${
                            role ? FACTION_META[role.faction].textClass : 'text-muted-rose'
                          }`}
                        >
                          <option value="">(brak roli)</option>
                          {GAME_ROLES.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name} ({FACTION_META[r.faction].shortLabel})
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        title="Usuń gracza z pokoju"
                        onClick={() => onRemovePlayer(p.id)}
                        className="p-1.5 rounded hover:bg-noir-surface text-muted-rose hover:text-red-300 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </aside>

        {/* ŚRODEK: konfiguracja i podgląd stołu */}
        <section className="bg-noir-surface/70 border border-noir-border rounded-2xl p-3 flex flex-col gap-3 min-h-[420px]">
          <div className="bg-noir-panel border border-noir-border rounded-xl p-2 flex items-center gap-2 text-xs overflow-x-auto whitespace-nowrap">
            <button
              type="button"
              onClick={() => {
                onChangeTableType('round')
                setSourceSeat(null)
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer shrink-0 ${
                gameState.tableType === 'round'
                  ? 'bg-crimson-600 border-crimson-500 text-white font-semibold'
                  : 'bg-noir-surface border-noir-border'
              }`}
            >
              <Circle className="w-3.5 h-3.5" />
              Okrągły / Wirtualny
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeTableType('rectangular')
                setSourceSeat(null)
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer shrink-0 ${
                gameState.tableType === 'rectangular'
                  ? 'bg-crimson-600 border-crimson-500 text-white font-semibold'
                  : 'bg-noir-surface border-noir-border'
              }`}
            >
              <RectangleHorizontal className="w-3.5 h-3.5" />
              Prostokątny
            </button>

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-noir-surface border border-noir-border cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={gameState.mgAtTable}
                onChange={(e) => {
                  onChangeMgAtTable(e.target.checked)
                  setSourceSeat(null)
                }}
                className="accent-crimson-600"
              />
              <span>MG przy stole</span>
            </label>

            <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-noir-surface border border-noir-border shrink-0">
              <span className="text-muted-rose">Miejsc:</span>
              <input
                type="number"
                min={Math.max(3, sortedPlayers.length)}
                max={14}
                value={gameState.seatCount}
                onChange={(e) => {
                  onChangeSeatCount(Number(e.target.value))
                  setSourceSeat(null)
                }}
                className="w-10 bg-transparent text-center font-semibold focus:outline-none"
              />
            </label>

            {gameState.tableType === 'rectangular' && (
              <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-noir-surface border border-noir-border shrink-0">
                <span className="text-muted-rose">
                  {gameState.mgAtTable ? 'Naprzeciwko MG:' : 'Krótkie boki:'}
                </span>
                {endSeatOptions.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      onChangeEndSeatsPreset(opt)
                      setSourceSeat(null)
                    }}
                    className={`w-5 h-5 rounded text-[11px] font-semibold cursor-pointer ${
                      rectSideCounts.right + rectSideCounts.left === opt
                        ? 'bg-crimson-600 text-white'
                        : 'hover:bg-noir-panel text-muted-rose'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setMoveMode((prev) => !prev)
                setSourceSeat(null)
              }}
              className={`ml-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer shrink-0 ${
                moveMode
                  ? 'bg-amber-600/30 border-amber-400 text-amber-200 font-semibold'
                  : 'bg-noir-surface border-noir-border text-muted-rose hover:text-parchment'
              }`}
            >
              <Move className="w-3.5 h-3.5" />
              Przenieś
            </button>
          </div>

          <div
            className={`h-8 rounded-lg border px-3 text-[11px] flex items-center justify-between shrink-0 ${
              moveMode
                ? 'bg-amber-950/40 border-amber-500/60 text-amber-100'
                : 'bg-noir-bg/50 border-noir-border/60 text-muted-rose'
            }`}
          >
            <span className="truncate">
              {moveMode
                ? sourceSeat === null
                  ? 'Kliknij miejsce lub gracza, którego chcesz przenieść.'
                  : `Wybrano miejsce #${sourceSeat + 1}. Kliknij ikonę „+” w docelowym punkcie.`
                : 'Ustaw kształt stołu i kliknij „Przenieś”, aby usadzić graczy jak przy prawdziwym stole.'}
            </span>
          </div>

          <div className="flex-1 flex items-center justify-center">
            <GameTable
              tableType={gameState.tableType}
              seatCount={gameState.seatCount}
              viewMode="host"
              mgAtTable={gameState.mgAtTable}
              rectEndSeats={gameState.rectEndSeats}
              rectSideCounts={rectSideCounts}
              swapSourceSeatIndex={moveMode ? sourceSeat : null}
              sourceLabel="PRZENIEŚ"
              moveSourceSeatIndex={moveMode ? sourceSeat : null}
              onMoveInsert={(target) => {
                if (sourceSeat === null) return
                onMoveInsert(sourceSeat, target)
                setSourceSeat(null)
              }}
              players={gameState.players}
              roles={GAME_ROLES}
              centerTitle={roomCode ? `POKÓJ ${roomCode}` : 'KONFIGURACJA'}
              centerSubtitle={`${sortedPlayers.length} / ${gameState.seatCount} graczy`}
              onSeatClick={
                moveMode
                  ? (seatIdx) => setSourceSeat((prev) => (prev === seatIdx ? null : seatIdx))
                  : undefined
              }
            />
          </div>
        </section>

        {/* PRAWA KOLUMNA: ręczny wybór Frakcja -> Gracz -> Klasa (neutralni) */}
        <aside className="bg-noir-surface border border-noir-border rounded-2xl p-3.5 flex flex-col gap-3 xl:max-h-[calc(100vh-92px)] overflow-hidden">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-display font-bold tracking-wide flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-crimson-500 shrink-0" />
                Przypisanie ról (ręcznie)
              </h2>
              <p className="text-[11px] text-muted-rose mt-0.5">
                Ustaw liczebność frakcji, a poniżej wybierz: gracz (oraz klasę dla neutralnych).
              </p>
            </div>
          </div>

          {/* Liczniki frakcji */}
          <div className="bg-noir-panel border border-noir-border rounded-xl p-3 space-y-2.5 text-xs shrink-0">
            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1 text-center">
                <span className="text-[11px] text-red-300 font-semibold block">Impostors</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={impostorCount}
                  onChange={(e) => updateImpostorCount(Number(e.target.value))}
                  className="w-full py-1.5 rounded-lg bg-noir-surface border border-red-700/60 text-center font-bold focus:outline-none"
                />
              </label>
              <label className="space-y-1 text-center">
                <span className="text-[11px] text-sky-300 font-semibold block">Crewmates</span>
                <input
                  type="number"
                  min={0}
                  max={12}
                  value={crewmateCount}
                  onChange={(e) => updateCrewmateCount(Number(e.target.value))}
                  className="w-full py-1.5 rounded-lg bg-noir-surface border border-sky-700/60 text-center font-bold focus:outline-none"
                />
              </label>
              <label className="space-y-1 text-center">
                <span className="text-[11px] text-amber-300 font-semibold block">Neutralni</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={neutralCount}
                  onChange={(e) => updateNeutralCount(Number(e.target.value))}
                  className="w-full py-1.5 rounded-lg bg-noir-surface border border-amber-700/60 text-center font-bold focus:outline-none"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
              <span className="text-muted-rose">
                Pól razem: <strong className="text-parchment">{poolTotal}</strong>
              </span>
              {sortedPlayers.length > 0 && poolTotal !== sortedPlayers.length && (
                <span className="text-amber-300">
                  Graczy: {sortedPlayers.length} (różnica: {poolTotal - sortedPlayers.length})
                </span>
              )}
            </div>

            {belowMinimum && (
              <div className="text-[11px] text-amber-200/90 bg-amber-950/35 border border-amber-600/40 rounded-lg p-2">
                Zasady sugerują minimum: 2 Impostorów, 1 Neutralnego i 2 Crewmates.
              </div>
            )}

            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={handlePullFromCurrentRoles}
                className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-noir-surface border border-noir-border hover:border-crimson-500 text-[11px] text-muted-rose hover:text-parchment cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Pobierz ze stołu
              </button>
              <button
                type="button"
                onClick={handleClearManualSlots}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-noir-surface border border-noir-border hover:border-red-400 text-[11px] text-muted-rose hover:text-red-200 cursor-pointer"
                title="Wyczyść wybranych graczy we wszystkich polach"
              >
                <Eraser className="w-3 h-3" />
                Wyczyść
              </button>
            </div>
          </div>

          {/* Ostrzeżenie o Podwójnym agencie */}
          {showDoubleAgentAlert && (
            <div className="bg-amber-950/60 border-2 border-amber-400 rounded-xl p-2.5 space-y-2 text-xs shrink-0">
              <div className="flex items-start gap-2 text-amber-100">
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span>
                  Wybrano <strong>Podwójnego agenta</strong>! Zgodnie z zasadami należy zmniejszyć
                  liczbę Impostorów o 1 i zwiększyć Neutralnych o 1.
                </span>
              </div>
              <button
                type="button"
                onClick={handleApplyDoubleAgentRule}
                className="w-full py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-noir-bg font-bold cursor-pointer"
              >
                Skoryguj (-1 Impostor, +1 Neutralny)
              </button>
            </div>
          )}

          {/* Lista pól: Frakcja -> Gracz -> Klasa (tylko dla neutralnych) */}
          <div className="flex-1 overflow-y-auto space-y-3 pr-1 min-h-[180px] text-xs">
            {/* Impostors */}
            <div className="rounded-xl border border-red-800/60 bg-red-950/20 p-2.5 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-red-300">
                Impostors ({impostorSlots.length})
              </div>
              {impostorSlots.length === 0 ? (
                <div className="text-[11px] text-muted-rose/75">Brak pól.</div>
              ) : (
                impostorSlots.map((playerId, idx) => {
                  const isDup = Boolean(playerId) && (playerUsageCount.get(playerId) ?? 0) > 1
                  return (
                    <div key={`imp-${idx}`} className="flex items-center gap-2">
                      <span className="text-[10px] text-red-300/80 w-4 text-right">{idx + 1}.</span>
                      <select
                        value={validPlayerIds.has(playerId) ? playerId : ''}
                        onChange={(e) =>
                          setImpostorSlots((prev) =>
                            prev.map((v, i) => (i === idx ? e.target.value : v)),
                          )
                        }
                        className={`flex-1 px-2 py-1.5 rounded-lg bg-noir-surface border text-xs focus:outline-none min-w-0 ${
                          isDup ? 'border-red-400 text-red-200' : 'border-red-700/60'
                        }`}
                      >
                        {renderPlayerOptions(playerId)}
                      </select>
                    </div>
                  )
                })
              )}
            </div>

            {/* Crewmates */}
            <div className="rounded-xl border border-sky-800/60 bg-sky-950/20 p-2.5 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                Crewmates ({crewmateSlots.length})
              </div>
              {crewmateSlots.length === 0 ? (
                <div className="text-[11px] text-muted-rose/75">Brak pól.</div>
              ) : (
                crewmateSlots.map((playerId, idx) => {
                  const isDup = Boolean(playerId) && (playerUsageCount.get(playerId) ?? 0) > 1
                  return (
                    <div key={`crew-${idx}`} className="flex items-center gap-2">
                      <span className="text-[10px] text-sky-300/80 w-4 text-right">{idx + 1}.</span>
                      <select
                        value={validPlayerIds.has(playerId) ? playerId : ''}
                        onChange={(e) =>
                          setCrewmateSlots((prev) =>
                            prev.map((v, i) => (i === idx ? e.target.value : v)),
                          )
                        }
                        className={`flex-1 px-2 py-1.5 rounded-lg bg-noir-surface border text-xs focus:outline-none min-w-0 ${
                          isDup ? 'border-red-400 text-red-200' : 'border-sky-700/60'
                        }`}
                      >
                        {renderPlayerOptions(playerId)}
                      </select>
                    </div>
                  )
                })
              )}
            </div>

            {/* Neutralni */}
            <div className="rounded-xl border border-amber-700/60 bg-amber-950/20 p-2.5 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                Neutralni ({neutralSlots.length})
              </div>
              {neutralSlots.length === 0 ? (
                <div className="text-[11px] text-muted-rose/75">Brak pól.</div>
              ) : (
                neutralSlots.map((slot, idx) => {
                  const isDup =
                    Boolean(slot.playerId) && (playerUsageCount.get(slot.playerId) ?? 0) > 1
                  return (
                    <div key={`neu-${idx}`} className="grid grid-cols-[16px_1fr_1fr] items-center gap-1.5">
                      <span className="text-[10px] text-amber-300/80 text-right">{idx + 1}.</span>
                      <select
                        value={validPlayerIds.has(slot.playerId) ? slot.playerId : ''}
                        onChange={(e) =>
                          setNeutralSlots((prev) =>
                            prev.map((v, i) =>
                              i === idx ? { ...v, playerId: e.target.value } : v,
                            ),
                          )
                        }
                        className={`px-2 py-1.5 rounded-lg bg-noir-surface border text-xs focus:outline-none min-w-0 ${
                          isDup ? 'border-red-400 text-red-200' : 'border-amber-700/60'
                        }`}
                      >
                        {renderPlayerOptions(slot.playerId)}
                      </select>
                      <select
                        value={slot.roleId}
                        onChange={(e) => {
                          const nextRoleId = e.target.value
                          setNeutralSlots((prev) =>
                            prev.map((v, i) => (i === idx ? { ...v, roleId: nextRoleId } : v)),
                          )
                          if (nextRoleId === 'podwojny-agent') {
                            setDoubleAgentAdjusted(false)
                          }
                        }}
                        className="px-2 py-1.5 rounded-lg bg-noir-surface border border-amber-500/70 text-amber-100 text-xs focus:outline-none min-w-0"
                      >
                        {NEUTRAL_ROLES.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )
                })
              )}
            </div>
          </div>

          {/* Ostrzeżenia i zatwierdzenie */}
          <div className="space-y-1.5 shrink-0">
            {duplicateNames.length > 0 && (
              <div className="text-[11px] text-red-100 bg-red-950/70 border border-red-500/80 rounded-lg px-2.5 py-1.5">
                Duplikat gracza: <strong>{duplicateNames.join(', ')}</strong> — popraw przed
                zastosowaniem.
              </div>
            )}
            {duplicateNames.length === 0 && unassignedPlayersCount > 0 && (
              <div className="text-[11px] text-muted-rose">
                Nieprzypisanych graczy w panelu: <strong>{unassignedPlayersCount}</strong>.
              </div>
            )}

            <button
              type="button"
              disabled={sortedPlayers.length === 0 || duplicateNames.length > 0}
              onClick={handleApplyAssignments}
              className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white font-display font-bold tracking-wider text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              {appliedFlash ? 'Zastosowano role!' : 'Zastosuj role do graczy'}
            </button>
          </div>
        </aside>
      </main>
    </div>
  )
}