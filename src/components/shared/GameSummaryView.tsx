import { useMemo } from 'react'
import {
  ArrowLeft,
  Biohazard,
  Edit3,
  HeartHandshake,
  LogOut,
  RotateCcw,
  Skull,
  Trophy,
  Users,
} from 'lucide-react'
import type {
  GameSummary,
  Player,
  RectSideCounts,
  RevealedPlayerView,
  TableType,
  WinnerKind,
} from '../../types/game'
import { GAME_ROLES, getRoleById } from '../../data/roles'
import { FACTION_META } from '../table/tableUtils'
import GameTable from '../table/GameTable'
import PlayerStatusBadges from '../player/PlayerStatusBadges'

interface GameSummaryViewProps {
  mode: 'host' | 'player'
  summary: GameSummary
  tableType: TableType
  seatCount: number
  mgAtTable: boolean
  rectEndSeats: number
  rectSideCounts?: RectSideCounts
  players: RevealedPlayerView[]
  myPlayerId?: string | null
  onBackToGame?: () => void
  onEditSummary?: () => void
  onNewGame?: () => void
  onLeave?: () => void
}

function winnerPillClass(kind: WinnerKind): string {
  if (kind === 'impostor') return 'bg-red-950/80 border-red-500 text-red-100'
  if (kind === 'crewmate') return 'bg-sky-950/80 border-sky-400 text-sky-100'
  if (kind === 'neutral_role' || kind === 'player') {
    return 'bg-amber-950/80 border-amber-400 text-amber-100'
  }
  return 'bg-purple-950/80 border-purple-400 text-purple-100'
}

function formatDayPolish(days: number): string {
  return days === 1 ? '1 dniu' : `${days} dniach`
}

export default function GameSummaryView({
  mode,
  summary,
  tableType,
  seatCount,
  mgAtTable,
  rectEndSeats,
  rectSideCounts,
  players,
  myPlayerId = null,
  onBackToGame,
  onEditSummary,
  onNewGame,
  onLeave,
}: GameSummaryViewProps) {
  const sortedPlayers = useMemo(
    () => players.slice().sort((a, b) => a.seatIndex - b.seatIndex),
    [players],
  )

  const playerMap = useMemo(() => {
    const map = new Map<string, RevealedPlayerView>()
    for (const p of players) map.set(p.id, p)
    return map
  }, [players])

  const patronOfWardMap = useMemo(() => {
    const map = new Map<string, RevealedPlayerView[]>()
    for (const p of sortedPlayers) {
      if (p.roleId === 'patron' && p.patronTargetId) {
        const list = map.get(p.patronTargetId) ?? []
        list.push(p)
        map.set(p.patronTargetId, list)
      }
    }
    return map
  }, [sortedPlayers])

  const patronPairs = useMemo(
    () =>
      sortedPlayers
        .filter((p) => p.roleId === 'patron')
        .map((patron) => ({
          patron,
          ward: patron.patronTargetId ? playerMap.get(patron.patronTargetId) ?? null : null,
        })),
    [sortedPlayers, playerMap],
  )

  const carriers = useMemo(
    () => sortedPlayers.filter((p) => p.roleId === 'nosiciel'),
    [sortedPlayers],
  )

  const infectedPlayers = useMemo(
    () => sortedPlayers.filter((p) => p.status.infected),
    [sortedPlayers],
  )

  const survivors = useMemo(
    () => sortedPlayers.filter((p) => p.status.alive),
    [sortedPlayers],
  )

  const eliminated = useMemo(
    () => sortedPlayers.filter((p) => !p.status.alive),
    [sortedPlayers],
  )

  const tablePlayers: Player[] = useMemo(
    () =>
      sortedPlayers.map((p) => ({
        id: p.id,
        token: p.id,
        nickname: p.nickname,
        seatIndex: p.seatIndex,
        roleId: p.roleId,
        connected: p.connected,
        hand: Array.from({ length: p.handCount }, (_, idx) => ({
          instanceId: `sum-${p.id}-${idx}`,
          cardId: '',
          values: {},
        })),
        playedCards: [],
        status: p.status,
        messages: [],
        patronTargetId: p.patronTargetId,
      })),
    [sortedPlayers],
  )

  const renderPlayerCard = (p: RevealedPlayerView) => {
    const role = getRoleById(p.roleId)
    const factionMeta = role ? FACTION_META[role.faction] : null
    const ward = p.roleId === 'patron' && p.patronTargetId ? playerMap.get(p.patronTargetId) : null
    const patronsForThis = patronOfWardMap.get(p.id) ?? []
    const isMe = myPlayerId !== null && p.id === myPlayerId

    return (
      <div
        key={p.id}
        className={`rounded-xl border p-2.5 space-y-2 text-xs ${
          p.status.alive
            ? 'bg-noir-panel border-noir-border'
            : 'bg-noir-panel/55 border-red-900/60 opacity-85'
        } ${isMe ? 'ring-1 ring-amber-400/70' : ''}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="font-display font-bold text-sm flex items-center gap-1.5 flex-wrap">
              <span>
                #{p.seatIndex + 1} {p.nickname}
              </span>
              {isMe && (
                <span className="text-[10px] font-sans px-1.5 py-0.2 rounded bg-amber-950 border border-amber-400/70 text-amber-200">
                  Ty
                </span>
              )}
            </div>
          </div>
          <span
            className={`px-2 py-0.5 rounded-lg border text-[11px] font-semibold ${
              factionMeta
                ? `${factionMeta.borderClass} ${factionMeta.textClass} bg-noir-surface`
                : 'border-noir-border text-muted-rose bg-noir-surface'
            }`}
          >
            {role?.name ?? 'Brak roli'}
            {factionMeta ? ` (${factionMeta.shortLabel})` : ''}
          </span>
        </div>

        <PlayerStatusBadges status={p.status} compact />

        {(ward || patronsForThis.length > 0 || p.roleId === 'nosiciel') && (
          <div className="flex flex-wrap gap-1.5 pt-1 border-t border-noir-border/60 text-[11px]">
            {ward && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-950/75 border border-sky-400/70 text-sky-100 font-semibold">
                <HeartHandshake className="w-3 h-3" />
                Podopieczny: {ward.nickname} ({getRoleById(ward.roleId)?.name ?? 'brak roli'})
              </span>
            )}
            {patronsForThis.map((pat) => (
              <span
                key={pat.id}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-950/70 border border-amber-400/60 text-amber-100"
              >
                <HeartHandshake className="w-3 h-3" />
                Patron: {pat.nickname}
              </span>
            ))}
            {p.roleId === 'nosiciel' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-lime-950/75 border border-lime-500/70 text-lime-100 font-semibold">
                <Biohazard className="w-3 h-3" />
                Zarażeni:{' '}
                {infectedPlayers.length > 0
                  ? infectedPlayers.map((i) => i.nickname).join(', ')
                  : 'brak'}
              </span>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-noir-bg text-parchment p-3 sm:p-4 flex flex-col gap-4">
      {/* Pasek górny */}
      <header className="bg-noir-surface border border-noir-border rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-display font-bold">
          <Trophy className="w-4 h-4 text-amber-300" />
          <span>Podsumowanie rozgrywki</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {mode === 'host' && onEditSummary && (
            <button
              type="button"
              onClick={onEditSummary}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-noir-panel border border-amber-500/60 hover:bg-amber-950/40 text-amber-200 font-semibold cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edytuj zwycięzców
            </button>
          )}
          {mode === 'host' && onBackToGame && (
            <button
              type="button"
              onClick={onBackToGame}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-noir-panel border border-noir-border hover:border-crimson-500 text-parchment font-semibold cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Wróć do gry (cofnij)
            </button>
          )}
          {mode === 'host' && onNewGame && (
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    'Rozpocząć nową rozgrywkę i wrócić do Lobby? Karty, statusy i przypisania Patronów zostaną wyczyszczone.',
                  )
                ) {
                  onNewGame()
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-crimson-600 hover:bg-crimson-500 text-white font-bold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Nowa rozgrywka (Lobby)
            </button>
          )}
          {mode === 'player' && onLeave && (
            <button
              type="button"
              onClick={onLeave}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-noir-panel border border-noir-border hover:border-red-400 text-muted-rose hover:text-parchment cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Opuść pokój
            </button>
          )}
        </div>
      </header>

      {/* Główny baner zwycięzców */}
      <section className="rounded-2xl border-2 border-amber-400/80 bg-[radial-gradient(ellipse_at_top,#431620_0%,#1c0c10_70%,#12080a_100%)] p-5 sm:p-7 text-center shadow-2xl space-y-3">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-950/75 border border-amber-400/70 text-amber-200 text-xs font-semibold uppercase tracking-[0.2em]">
          <Trophy className="w-3.5 h-3.5" />
          Wygrana po {formatDayPolish(summary.dayCount)}
        </div>

        <h1 className="font-display font-extrabold text-2xl sm:text-4xl text-parchment tracking-wide break-words">
          {summary.customHeadline
            ? summary.customHeadline
            : summary.winners.length > 0
              ? `Wygrywają: ${summary.winners.map((w) => w.label).join(' + ')}`
              : 'Koniec gry'}
        </h1>

        {summary.winners.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {summary.winners.map((w) => (
              <span
                key={w.id}
                className={`px-3 py-1 rounded-xl border text-xs sm:text-sm font-bold ${winnerPillClass(w.kind)}`}
              >
                {w.label}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Odkryty stół + relacje specjalne */}
      <section className="bg-noir-surface/75 border border-noir-border rounded-2xl p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display font-bold text-sm sm:text-base text-parchment">
            Odkryty stół — wszystkie role i statusy końcowe
          </h2>
          <span className="text-xs text-muted-rose">
            Przeżyło {survivors.length} z {sortedPlayers.length} graczy
          </span>
        </div>

        <GameTable
          tableType={tableType}
          seatCount={seatCount}
          viewMode="host"
          mgAtTable={mgAtTable}
          rectEndSeats={rectEndSeats}
          rectSideCounts={rectSideCounts}
          players={tablePlayers}
          roles={GAME_ROLES}
          showRelationBadges
          centerTitle="KONIEC"
          centerSubtitle={`Dzień ${summary.dayCount}`}
        />

        {(patronPairs.length > 0 || carriers.length > 0 || infectedPlayers.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2 border-t border-noir-border/70 text-xs">
            {patronPairs.length > 0 && (
              <div className="rounded-xl bg-sky-950/30 border border-sky-500/50 p-3 space-y-1.5">
                <div className="font-semibold text-sky-200 flex items-center gap-1.5">
                  <HeartHandshake className="w-4 h-4" />
                  Powiązania Patron ↔ Podopieczny
                </div>
                {patronPairs.map(({ patron, ward }) => (
                  <div key={patron.id} className="text-parchment">
                    <strong>{patron.nickname}</strong> (Patron) →{' '}
                    {ward ? (
                      <>
                        <strong>{ward.nickname}</strong> ({getRoleById(ward.roleId)?.name ?? 'brak roli'})
                      </>
                    ) : (
                      <span className="text-muted-rose">brak przypisanego podopiecznego</span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {(carriers.length > 0 || infectedPlayers.length > 0) && (
              <div className="rounded-xl bg-lime-950/30 border border-lime-500/50 p-3 space-y-1.5">
                <div className="font-semibold text-lime-200 flex items-center gap-1.5">
                  <Biohazard className="w-4 h-4" />
                  Nosiciel i zarażeni na koniec gry
                </div>
                {carriers.length > 0 ? (
                  <div className="text-parchment">
                    Nosiciel: <strong>{carriers.map((c) => c.nickname).join(', ')}</strong>
                  </div>
                ) : (
                  <div className="text-muted-rose">Brak Nosiciela w tabeli ról.</div>
                )}
                <div className="text-parchment">
                  Zarażeni:{' '}
                  {infectedPlayers.length > 0 ? (
                    <strong>{infectedPlayers.map((i) => i.nickname).join(', ')}</strong>
                  ) : (
                    <span className="text-muted-rose">nikt nie kończy gry jako zarażony</span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Listy: Przeżyli / Wyeliminowani */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="bg-noir-surface border border-emerald-700/50 rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm text-emerald-200 flex items-center gap-1.5">
              <Users className="w-4 h-4" />
              Przeżyli ({survivors.length})
            </h3>
          </div>
          {survivors.length === 0 ? (
            <div className="text-xs text-muted-rose text-center py-6 bg-noir-panel/40 rounded-xl border border-dashed border-noir-border">
              Nikt nie przeżył do końca gry.
            </div>
          ) : (
            <div className="space-y-2">{survivors.map(renderPlayerCard)}</div>
          )}
        </div>

        <div className="bg-noir-surface border border-red-800/50 rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm text-red-200 flex items-center gap-1.5">
              <Skull className="w-4 h-4" />
              Wyeliminowani ({eliminated.length})
            </h3>
          </div>
          {eliminated.length === 0 ? (
            <div className="text-xs text-muted-rose text-center py-6 bg-noir-panel/40 rounded-xl border border-dashed border-noir-border">
              Nikt nie został wyeliminowany.
            </div>
          ) : (
            <div className="space-y-2">{eliminated.map(renderPlayerCard)}</div>
          )}
        </div>
      </section>
    </div>
  )
}