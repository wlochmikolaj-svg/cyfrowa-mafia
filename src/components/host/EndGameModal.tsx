import { useMemo, useState } from 'react'
import { Flag, Minus, Plus, Trash2, Trophy, X } from 'lucide-react'
import type { GameSummary, Player, WinnerEntity, WinnerKind } from '../../types/game'
import { NEUTRAL_ROLES, getRoleById } from '../../data/roles'

interface EndGameModalProps {
  players: Player[]
  initialDayCount: number
  initialSummary?: GameSummary | null
  onConfirm: (summary: GameSummary) => void
  onClose: () => void
}

function makeWinnerId(): string {
  return `win-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function winnerChipClass(kind: WinnerKind): string {
  if (kind === 'impostor') return 'bg-red-950/75 border-red-500/80 text-red-100'
  if (kind === 'crewmate') return 'bg-sky-950/75 border-sky-400/80 text-sky-100'
  if (kind === 'neutral_role' || kind === 'player') {
    return 'bg-amber-950/75 border-amber-400/80 text-amber-100'
  }
  return 'bg-purple-950/75 border-purple-400/80 text-purple-100'
}

export default function EndGameModal({
  players,
  initialDayCount,
  initialSummary = null,
  onConfirm,
  onClose,
}: EndGameModalProps) {
  const [winners, setWinners] = useState<WinnerEntity[]>(
    () => initialSummary?.winners ?? [],
  )
  const [dayCount, setDayCount] = useState<number>(
    () => initialSummary?.dayCount ?? Math.max(1, initialDayCount),
  )
  const [selectedNeutralRoleId, setSelectedNeutralRoleId] = useState<string>(
    () => NEUTRAL_ROLES[0]?.id ?? 'patron',
  )
  const [customEntityText, setCustomEntityText] = useState('')
  const [customHeadline, setCustomHeadline] = useState(
    () => initialSummary?.customHeadline ?? '',
  )

  const neutralPlayers = useMemo(
    () =>
      players
        .slice()
        .sort((a, b) => a.seatIndex - b.seatIndex)
        .filter((p) => getRoleById(p.roleId)?.faction === 'neutral'),
    [players],
  )

  const hasFaction = (kind: 'impostor' | 'crewmate') =>
    winners.some((w) => w.kind === kind)

  const addFaction = (kind: 'impostor' | 'crewmate', label: string) => {
    if (hasFaction(kind)) return
    setWinners((prev) => [...prev, { id: makeWinnerId(), kind, label }])
  }

  const addSpecificPlayer = (player: Player) => {
    if (winners.some((w) => w.kind === 'player' && w.playerId === player.id)) return
    const role = getRoleById(player.roleId)
    const label = role ? `${role.name} (${player.nickname})` : player.nickname
    setWinners((prev) => [
      ...prev,
      {
        id: makeWinnerId(),
        kind: 'player',
        label,
        roleId: player.roleId ?? undefined,
        playerId: player.id,
      },
    ])
  }

  const addGenericNeutralRole = () => {
    const role = getRoleById(selectedNeutralRoleId)
    if (!role) return
    setWinners((prev) => [
      ...prev,
      {
        id: makeWinnerId(),
        kind: 'neutral_role',
        label: role.name,
        roleId: role.id,
      },
    ])
  }

  const addCustomEntity = () => {
    const clean = customEntityText.trim()
    if (!clean) return
    setWinners((prev) => [...prev, { id: makeWinnerId(), kind: 'custom', label: clean }])
    setCustomEntityText('')
  }

  const removeWinner = (id: string) => {
    setWinners((prev) => prev.filter((w) => w.id !== id))
  }

  const previewHeadline =
    customHeadline.trim() || winners.map((w) => w.label).join(' + ')

  const canSubmit = winners.length > 0 || customHeadline.trim().length > 0

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-noir-surface border border-amber-500/60 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-noir-border bg-noir-panel/70 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Trophy className="w-5 h-5 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base text-parchment">
                {initialSummary ? 'Edytuj podsumowanie rozgrywki' : 'Zakończ rozgrywkę'}
              </h2>
              <p className="text-[11px] text-muted-rose">
                Dodaj dowolną liczbę zwycięskich frakcji, klas lub konkretnych graczy.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-noir-panel border border-noir-border hover:border-crimson-500 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {/* Liczba dni */}
          <div className="flex items-center justify-between gap-2 bg-noir-panel border border-noir-border rounded-xl px-3 py-2.5">
            <div>
              <div className="font-semibold text-parchment">Po ilu dniach zakończono grę?</div>
              <div className="text-[11px] text-muted-rose">
                Wyświetli się jako „Wygrana po {dayCount} {dayCount === 1 ? 'dniu' : 'dniach'}”.
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDayCount((d) => Math.max(1, d - 1))}
                className="w-8 h-8 rounded-lg bg-noir-surface border border-noir-border hover:border-amber-400 flex items-center justify-center cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="min-w-[32px] text-center font-display font-extrabold text-lg text-amber-200">
                {dayCount}
              </span>
              <button
                type="button"
                onClick={() => setDayCount((d) => d + 1)}
                className="w-8 h-8 rounded-lg bg-noir-surface border border-noir-border hover:border-amber-400 flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Główne frakcje */}
          <div className="space-y-1.5">
            <div className="text-[11px] uppercase tracking-wider text-muted-rose font-semibold">
              1. Główne frakcje
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={hasFaction('impostor')}
                onClick={() => addFaction('impostor', 'Impostors')}
                className="py-2 rounded-xl border border-red-500/70 bg-red-950/55 hover:bg-red-900/70 disabled:opacity-40 text-red-100 font-bold cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Impostors
              </button>
              <button
                type="button"
                disabled={hasFaction('crewmate')}
                onClick={() => addFaction('crewmate', 'Crewmates')}
                className="py-2 rounded-xl border border-sky-400/70 bg-sky-950/55 hover:bg-sky-900/70 disabled:opacity-40 text-sky-100 font-bold cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Crewmates
              </button>
            </div>
          </div>

          {/* Konkretni neutralni gracze w grze */}
          {neutralPlayers.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] uppercase tracking-wider text-muted-rose font-semibold">
                2. Konkretni neutralni gracze z tej partii
              </div>
              <div className="flex flex-wrap gap-1.5">
                {neutralPlayers.map((p) => {
                  const role = getRoleById(p.roleId)
                  const alreadyAdded = winners.some(
                    (w) => w.kind === 'player' && w.playerId === p.id,
                  )
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() => addSpecificPlayer(p)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-500/60 bg-amber-950/45 hover:bg-amber-900/60 disabled:opacity-35 text-amber-100 font-semibold cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      {role?.name ?? 'Neutralny'} ({p.nickname})
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Ogólna klasa neutralna + własna encja */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="text-[11px] uppercase tracking-wider text-muted-rose font-semibold">
                Dodaj klasę neutralną (ogólnie)
              </div>
              <div className="flex gap-1.5">
                <select
                  value={selectedNeutralRoleId}
                  onChange={(e) => setSelectedNeutralRoleId(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-noir-panel border border-noir-border text-xs min-w-0"
                >
                  {NEUTRAL_ROLES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={addGenericNeutralRole}
                  className="px-3 py-1.5 rounded-lg bg-amber-600/35 border border-amber-400/70 hover:bg-amber-600/55 text-amber-100 font-semibold cursor-pointer shrink-0"
                >
                  Dodaj
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] uppercase tracking-wider text-muted-rose font-semibold">
                Dodaj własną encję
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={customEntityText}
                  onChange={(e) => setCustomEntityText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addCustomEntity()
                    }
                  }}
                  placeholder="Np. Tajny sojusz..."
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-noir-panel border border-noir-border focus:border-amber-400 focus:outline-none text-xs min-w-0"
                />
                <button
                  type="button"
                  disabled={!customEntityText.trim()}
                  onClick={addCustomEntity}
                  className="px-3 py-1.5 rounded-lg bg-purple-700/45 border border-purple-400/70 hover:bg-purple-700/65 disabled:opacity-40 text-purple-100 font-semibold cursor-pointer shrink-0"
                >
                  Dodaj
                </button>
              </div>
            </div>
          </div>

          {/* Lista wybranych zwycięzców (bez limitu) */}
          <div className="bg-noir-panel border border-noir-border rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-wider text-muted-rose font-semibold">
                Wybrane zwycięskie encje ({winners.length})
              </span>
              {winners.length > 0 && (
                <button
                  type="button"
                  onClick={() => setWinners([])}
                  className="text-[11px] text-red-300 hover:text-red-200 cursor-pointer"
                >
                  Wyczyść wszystkie
                </button>
              )}
            </div>

            {winners.length === 0 ? (
              <div className="text-center py-4 text-muted-rose/75 border border-dashed border-noir-border rounded-lg">
                Nie dodano jeszcze żadnego zwycięzcy. Kliknij przyciski powyżej, aby zbudować
                listę (możesz dodać np. Crewmates + Patron + Podwójny agent albo nawet 10+ pozycji).
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {winners.map((w) => (
                  <span
                    key={w.id}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold ${winnerChipClass(w.kind)}`}
                  >
                    <span>{w.label}</span>
                    <button
                      type="button"
                      onClick={() => removeWinner(w.id)}
                      className="opacity-75 hover:opacity-100 cursor-pointer"
                      title="Usuń z listy zwycięzców"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Opcjonalny własny nagłówek */}
          <div className="space-y-1">
            <label className="block text-[11px] text-muted-rose">
              Opcjonalny własny napis główny banera (zostaw puste, by złączyć listę znakiem „+”)
            </label>
            <input
              type="text"
              value={customHeadline}
              onChange={(e) => setCustomHeadline(e.target.value)}
              placeholder="Zostaw puste dla automatycznego napisu"
              className="w-full px-3 py-1.5 rounded-lg bg-noir-panel border border-noir-border focus:border-amber-400 focus:outline-none text-xs"
            />
          </div>

          {/* Podgląd banera */}
          {canSubmit && (
            <div className="rounded-xl border border-amber-500/60 bg-gradient-to-r from-noir-panel via-crimson-700/20 to-noir-panel p-3 text-center">
              <div className="text-[10px] uppercase tracking-[0.2em] text-amber-300 font-semibold">
                Podgląd • Wygrana po {dayCount} {dayCount === 1 ? 'dniu' : 'dniach'}
              </div>
              <div className="font-display font-extrabold text-base sm:text-lg text-parchment mt-1 break-words">
                Wygrywają: {previewHeadline}
              </div>
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-noir-border bg-noir-panel/70 flex items-center justify-end gap-2 text-xs">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl bg-noir-surface border border-noir-border hover:border-crimson-500 text-muted-rose hover:text-parchment font-semibold cursor-pointer"
          >
            Anuluj
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() =>
              onConfirm({
                winners,
                customHeadline: customHeadline.trim() || undefined,
                dayCount: Math.max(1, dayCount),
                endedAt: initialSummary?.endedAt ?? Date.now(),
              })
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-noir-bg font-display font-bold tracking-wider cursor-pointer"
          >
            <Flag className="w-3.5 h-3.5" />
            {initialSummary ? 'Zapisz zmiany' : 'Zakończ i pokaż podsumowanie'}
          </button>
        </div>
      </div>
    </div>
  )
}