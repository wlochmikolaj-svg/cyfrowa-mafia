import { useMemo, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Circle,
  Copy,
  Crown,
  Link2,
  Loader2,
  Move,
  Play,
  RectangleHorizontal,
  RefreshCw,
  Shuffle,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react'
import type { GameState, Player, RectSideCounts, TableType } from '../../types/game'
import { GAME_ROLES, NEUTRAL_ROLES, getRoleById } from '../../data/roles'
import { FACTION_META } from '../table/tableUtils'
import GameTable, { type MoveInsertTarget } from '../table/GameTable'
import { buildJoinUrl, type HostNetStatus } from '../../network/peerService'
import { shuffle } from '../../utils/gameHelpers'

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

  // Dwuetapowe losowanie ról
  const [impostorCount, setImpostorCount] = useState(3)
  const [crewmateCount, setCrewmateCount] = useState(3)
  const [neutralCount, setNeutralCount] = useState(2)
  const [draftedPool, setDraftedPool] = useState<string[]>([])
  const [doubleAgentAdjusted, setDoubleAgentAdjusted] = useState(false)

  const sortedPlayers = useMemo(
    () => gameState.players.slice().sort((a, b) => a.seatIndex - b.seatIndex),
    [gameState.players],
  )

  const joinUrl = roomCode ? buildJoinUrl(roomCode) : ''
  const poolTotal = impostorCount + crewmateCount + neutralCount
  const hasDoubleAgentInPool = draftedPool.includes('podwojny-agent')
  const showDoubleAgentAlert = hasDoubleAgentInPool && !doubleAgentAdjusted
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

  const handleDraftPool = () => {
    const pool: string[] = []
    for (let i = 0; i < impostorCount; i++) pool.push('impostor')
    for (let i = 0; i < crewmateCount; i++) pool.push('crewmate')

    const shuffledNeutrals = shuffle(NEUTRAL_ROLES.map((r) => r.id))
    for (let i = 0; i < neutralCount; i++) {
      if (i < shuffledNeutrals.length) {
        pool.push(shuffledNeutrals[i])
      } else {
        pool.push(NEUTRAL_ROLES[Math.floor(Math.random() * NEUTRAL_ROLES.length)].id)
      }
    }

    setDraftedPool(pool)
    setDoubleAgentAdjusted(false)
  }

  const handleApplyDoubleAgentRule = () => {
    const next = [...draftedPool]
    const impIdx = next.indexOf('impostor')
    if (impIdx !== -1) {
      next.splice(impIdx, 1)
    }
    const usedNeutrals = new Set(next.filter((id) => getRoleById(id)?.faction === 'neutral'))
    const available = NEUTRAL_ROLES.filter((r) => !usedNeutrals.has(r.id))
    const source = available.length > 0 ? available : NEUTRAL_ROLES
    const picked = source[Math.floor(Math.random() * source.length)]
    if (picked) next.push(picked.id)

    setDraftedPool(next)
    setImpostorCount(next.filter((id) => getRoleById(id)?.faction === 'impostor').length)
    setCrewmateCount(next.filter((id) => getRoleById(id)?.faction === 'crewmate').length)
    setNeutralCount(next.filter((id) => getRoleById(id)?.faction === 'neutral').length)
    setDoubleAgentAdjusted(true)
  }

  const handleChangeDraftSlot = (index: number, nextRoleId: string) => {
    const next = draftedPool.map((id, i) => (i === index ? nextRoleId : id))
    setDraftedPool(next)
    setImpostorCount(next.filter((id) => getRoleById(id)?.faction === 'impostor').length)
    setCrewmateCount(next.filter((id) => getRoleById(id)?.faction === 'crewmate').length)
    setNeutralCount(next.filter((id) => getRoleById(id)?.faction === 'neutral').length)
    if (nextRoleId === 'podwojny-agent') {
      setDoubleAgentAdjusted(false)
    }
  }

  const handleDistributeRandomly = () => {
    if (draftedPool.length === 0 || sortedPlayers.length === 0) return
    const shuffledRoles = shuffle(draftedPool)
    const assignments: Record<string, string | null> = {}
    sortedPlayers.forEach((p, idx) => {
      assignments[p.id] = shuffledRoles[idx] ?? null
    })
    onAssignRolesMap(assignments)
  }

  const handleManualRole = (player: Player, roleId: string) => {
    onAssignRolesMap({ [player.id]: roleId || null })
  }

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
            {savedResumeInfo.phase === 'playing' ? 'Rozgrywka' : 'Lobby'}). Chcesz ją wznowić?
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

      <main className="flex-1 grid grid-cols-1 xl:grid-cols-[330px_minmax(0,1fr)_350px] gap-3 min-h-0">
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

        {/* PRAWA KOLUMNA: dwuetapowe losowanie ról */}
        <aside className="bg-noir-surface border border-noir-border rounded-2xl p-3.5 flex flex-col gap-3">
          <div>
            <h2 className="text-sm font-display font-bold tracking-wide">
              Dwuetapowe losowanie ról
            </h2>
            <p className="text-[11px] text-muted-rose mt-0.5">
              Najpierw wylosuj pulę i sprawdź, czy nie wypadł Podwójny agent — potem rozdaj role.
            </p>
          </div>

          {/* Liczniki */}
          <div className="bg-noir-panel border border-noir-border rounded-xl p-3 space-y-2.5 text-xs">
            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1 text-center">
                <span className="text-[11px] text-red-300 font-semibold block">Impostorzy</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={impostorCount}
                  onChange={(e) => setImpostorCount(Math.max(0, Number(e.target.value) || 0))}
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
                  onChange={(e) => setCrewmateCount(Math.max(0, Number(e.target.value) || 0))}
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
                  onChange={(e) => setNeutralCount(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full py-1.5 rounded-lg bg-noir-surface border border-amber-700/60 text-center font-bold focus:outline-none"
                />
              </label>
            </div>

            <div className="flex items-center justify-between text-[11px]">
              <span className="text-muted-rose">
                Razem w puli: <strong className="text-parchment">{poolTotal}</strong>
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

            <button
              type="button"
              onClick={handleDraftPool}
              className="w-full py-2.5 rounded-xl bg-crimson-600 hover:bg-crimson-500 text-white font-display font-bold tracking-wider text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Shuffle className="w-4 h-4" />
              1. Wylosuj pulę ról (podgląd MG)
            </button>
          </div>

          {/* Ostrzeżenie o Podwójnym agencie */}
          {showDoubleAgentAlert && (
            <div className="bg-amber-950/60 border-2 border-amber-400 rounded-xl p-3 space-y-2 text-xs">
              <div className="flex items-start gap-2 text-amber-100">
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span>
                  W puli wylosował się <strong>Podwójny agent</strong>! Zgodnie z zasadami należy
                  zmniejszyć liczbę Impostorów o 1 i zwiększyć Neutralnych o 1.
                </span>
              </div>
              <button
                type="button"
                onClick={handleApplyDoubleAgentRule}
                className="w-full py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-noir-bg font-bold cursor-pointer"
              >
                Skoryguj (-1 Impostor, +1 Neutralny)
              </button>
            </div>
          )}

          {/* Podgląd wylosowanej puli */}
          <div className="flex-1 bg-noir-panel border border-noir-border rounded-xl p-3 flex flex-col gap-2 min-h-[160px]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-muted-rose uppercase tracking-wider text-[11px]">
                Wylosowana pula ({draftedPool.length})
              </span>
              {doubleAgentAdjusted && (
                <span className="text-[10px] text-emerald-300">Skorygowano</span>
              )}
            </div>

            {draftedPool.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-muted-rose/75 text-center px-2">
                Kliknij „Wylosuj pulę ról”, aby zobaczyć wylosowane funkcje przed rozdaniem.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-1">
                {draftedPool.map((roleId, idx) => {
                  const role = getRoleById(roleId)
                  const factionClass = role
                    ? FACTION_META[role.faction].borderClass
                    : 'border-noir-border'
                  return (
                    <div key={`${roleId}-${idx}`} className="flex items-center gap-2">
                      <span className="text-[10px] text-muted-rose w-4 text-right">
                        {idx + 1}.
                      </span>
                      <select
                        value={roleId}
                        onChange={(e) => handleChangeDraftSlot(idx, e.target.value)}
                        className={`flex-1 px-2 py-1 rounded-lg bg-noir-surface border text-xs focus:outline-none ${factionClass}`}
                      >
                        {GAME_ROLES.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} ({FACTION_META[r.faction].shortLabel})
                          </option>
                        ))}
                      </select>
                    </div>
                  )
                })}
              </div>
            )}

            <button
              type="button"
              disabled={draftedPool.length === 0 || sortedPlayers.length === 0}
              onClick={handleDistributeRandomly}
              className="mt-auto w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white font-display font-bold tracking-wider text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              2. Rozdaj role losowo
            </button>
          </div>
        </aside>
      </main>
    </div>
  )
}