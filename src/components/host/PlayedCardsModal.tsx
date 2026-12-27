import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  Archive,
  Check,
  Eye,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import type { CardDefinition, CardInstance, Player } from '../../types/game'
import { CARD_CATEGORIES } from '../../data/cardCategories'
import { summarizeCardValues } from '../../utils/gameHelpers'

interface PlayedCardsModalProps {
  players: Player[]
  cardMap: Map<string, CardDefinition>
  resolvedInstanceIds: string[]
  onToggleResolved: (instanceId: string) => void
  onSelectPlayer: (playerId: string) => void
  onInspectCard: (card: CardDefinition, instance: CardInstance) => void
  onDiscard: (playerId: string, instanceId: string) => void
  onAside: (playerId: string, instanceId: string) => void
  onReturnToHand: (playerId: string, instanceId: string) => void
  onDiscardAllResolved: () => void
  onClose: () => void
}

type SortMode = 'power' | 'player'
type FilterMode = 'all' | 'unresolved' | 'secret'

interface FlatPlayedEntry {
  player: Player
  instance: CardInstance
  card: CardDefinition | undefined
  power: number
  isResolved: boolean
  hasWymiana: boolean
  summary: ReturnType<typeof summarizeCardValues>
}

export default function PlayedCardsModal({
  players,
  cardMap,
  resolvedInstanceIds,
  onToggleResolved,
  onSelectPlayer,
  onInspectCard,
  onDiscard,
  onAside,
  onReturnToHand,
  onDiscardAllResolved,
  onClose,
}: PlayedCardsModalProps) {
  const [sortMode, setSortMode] = useState<SortMode>('power')
  const [filterMode, setFilterMode] = useState<FilterMode>('all')

  const resolvedSet = useMemo(() => new Set(resolvedInstanceIds), [resolvedInstanceIds])

  const allEntries = useMemo<FlatPlayedEntry[]>(() => {
    const rows: FlatPlayedEntry[] = []
    for (const player of players) {
      for (const instance of player.playedCards) {
        const card = cardMap.get(instance.cardId)
        const summary = summarizeCardValues(card, instance.values)
        const hasWymiana =
          summary.some(
            (item) => typeof item.value === 'string' && item.value.toLowerCase().includes('wymiana'),
          ) ||
          Object.values(instance.values).some(
            (v) => typeof v === 'string' && v.toLowerCase().includes('wymiana'),
          )

        rows.push({
          player,
          instance,
          card,
          power: card?.power ?? 99,
          isResolved: resolvedSet.has(instance.instanceId),
          hasWymiana,
          summary,
        })
      }
    }
    return rows
  }, [players, cardMap, resolvedSet])

  const visibleEntries = useMemo(() => {
    const filtered = allEntries.filter((e) => {
      if (filterMode === 'unresolved') return !e.isResolved
      if (filterMode === 'secret') return Boolean(e.card?.isSecret)
      return true
    })

    return filtered.slice().sort((a, b) => {
      if (sortMode === 'power') {
        if (a.power !== b.power) return a.power - b.power
        if (a.player.seatIndex !== b.player.seatIndex) {
          return a.player.seatIndex - b.player.seatIndex
        }
        return (a.card?.name ?? '').localeCompare(b.card?.name ?? '', 'pl')
      }
      if (a.player.seatIndex !== b.player.seatIndex) {
        return a.player.seatIndex - b.player.seatIndex
      }
      return a.power - b.power
    })
  }, [allEntries, filterMode, sortMode])

  const resolvedCount = useMemo(
    () => allEntries.filter((e) => e.isResolved).length,
    [allEntries],
  )
  const secretCount = useMemo(
    () => allEntries.filter((e) => e.card?.isSecret).length,
    [allEntries],
  )

  return (
    <div
      className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-noir-surface border border-noir-border rounded-2xl w-full max-w-4xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Nagłówek */}
        <div className="px-4 py-3 border-b border-noir-border flex flex-wrap items-center justify-between gap-2 bg-noir-panel/60">
          <div className="min-w-0">
            <h2 className="font-display font-bold text-base sm:text-lg text-parchment flex items-center gap-2">
              Zagrane karty wszystkich graczy ({allEntries.length})
              {resolvedCount > 0 && (
                <span className="text-[11px] font-sans font-semibold px-2 py-0.5 rounded-full bg-emerald-950/70 border border-emerald-500/60 text-emerald-200">
                  Rozpatrzone: {resolvedCount}
                </span>
              )}
            </h2>
            <p className="text-[11px] text-muted-rose">
              Domyślnie posortowane według kolejności rozpatrywania (siła 1–5). Cofnięcie na rękę
              automatycznie czyści wpisane pola.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-noir-panel border border-noir-border hover:border-crimson-500 cursor-pointer shrink-0"
            title="Zamknij"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Pasek sortowania i filtrów */}
        <div className="px-4 py-2.5 border-b border-noir-border/70 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-muted-rose mr-1">Filtr:</span>
            {(
              [
                ['all', `Wszystkie (${allEntries.length})`],
                ['unresolved', `Nierozpatrzone (${allEntries.length - resolvedCount})`],
                ['secret', `Ukryte 🤫 (${secretCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterMode(key)}
                className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                  filterMode === key
                    ? 'bg-crimson-600/35 border-crimson-500 text-parchment font-semibold'
                    : 'bg-noir-panel border-noir-border text-muted-rose hover:text-parchment'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-muted-rose mr-1">Sortuj:</span>
            <button
              type="button"
              onClick={() => setSortMode('power')}
              className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                sortMode === 'power'
                  ? 'bg-amber-600/30 border-amber-400 text-amber-100 font-semibold'
                  : 'bg-noir-panel border-noir-border text-muted-rose hover:text-parchment'
              }`}
            >
              Po sile (1–5)
            </button>
            <button
              type="button"
              onClick={() => setSortMode('player')}
              className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                sortMode === 'player'
                  ? 'bg-amber-600/30 border-amber-400 text-amber-100 font-semibold'
                  : 'bg-noir-panel border-noir-border text-muted-rose hover:text-parchment'
              }`}
            >
              Po graczu
            </button>
          </div>
        </div>

        {/* Lista zagranych kart */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {visibleEntries.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-rose bg-noir-panel/40 rounded-xl border border-dashed border-noir-border">
              {allEntries.length === 0
                ? 'Żaden gracz nie zagrał jeszcze kart w tej rundzie.'
                : 'Brak kart pasujących do wybranego filtra.'}
            </div>
          ) : (
            visibleEntries.map((entry) => {
              const { player, instance, card, isResolved, hasWymiana, summary } = entry
              const meta = card ? CARD_CATEGORIES[card.category] : CARD_CATEGORIES.common

              return (
                <div
                  key={instance.instanceId}
                  className={`rounded-xl border p-3 transition flex flex-col gap-2.5 ${
                    isResolved
                      ? 'bg-emerald-950/20 border-emerald-700/60 opacity-80'
                      : hasWymiana
                        ? 'bg-amber-950/25 border-amber-500/80'
                        : 'bg-noir-panel border-crimson-500/50'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => onToggleResolved(instance.instanceId)}
                        title={isResolved ? 'Odznacz jako nierozpatrzone' : 'Oznacz jako rozpatrzone'}
                        className={`mt-0.5 w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer ${
                          isResolved
                            ? 'bg-emerald-600 border-emerald-400 text-noir-bg'
                            : 'bg-noir-surface border-noir-border hover:border-emerald-400 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold">
                          {card?.power !== undefined ? (
                            <span className="px-2 py-0.5 rounded-md bg-crimson-700/45 border border-crimson-500/70 text-xs text-parchment font-display">
                              Siła {card.power}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md bg-noir-surface border border-noir-border text-[11px] text-muted-rose">
                              Brak siły
                            </span>
                          )}

                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${meta.dotClass}`} />
                          <span className={isResolved ? 'line-through text-muted-rose' : 'text-parchment'}>
                            {card?.name ?? `Nieznana karta (${instance.cardId})`}
                          </span>

                          {card?.isSecret && (
                            <span
                              title="Efekt ukryty — nie czytaj na głos!"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-950/80 border border-purple-400/70 text-purple-100 text-[11px]"
                            >
                              🤫 Ukryte
                            </span>
                          )}
                          {card?.isOneTime && (
                            <span className="px-1.5 py-0.5 rounded-md bg-amber-950/70 border border-amber-500/60 text-amber-200 text-[10px]">
                              1× jednorazowa
                            </span>
                          )}
                          {hasWymiana && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/25 border border-amber-400 text-amber-100 text-[11px]">
                              <AlertTriangle className="w-3 h-3" />
                              WYMIANA
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-muted-rose">
                          <span>
                            Zagrał(a):{' '}
                            <button
                              type="button"
                              onClick={() => {
                                onSelectPlayer(player.id)
                                onClose()
                              }}
                              className="font-semibold text-parchment hover:text-crimson-glow underline decoration-dotted cursor-pointer"
                            >
                              #{player.seatIndex + 1} {player.nickname}
                            </button>
                          </span>
                          <span>• {meta.shortLabel}</span>
                          {!player.status.alive && (
                            <span className="text-red-300 font-semibold">(Wyeliminowany)</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {card && (
                      <button
                        type="button"
                        onClick={() => onInspectCard(card, instance)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-noir-surface border border-noir-border hover:border-crimson-500 text-xs cursor-pointer shrink-0"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Podgląd
                      </button>
                    )}
                  </div>

                  {summary.length > 0 && (
                    <div className="bg-noir-bg/70 border border-noir-border/80 rounded-lg px-3 py-2 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs">
                      {summary.map((item) => (
                        <div key={item.id} className="flex items-center justify-between gap-2">
                          <span className="text-muted-rose truncate">{item.label}:</span>
                          <span
                            className={`font-semibold text-right break-words ${
                              item.checked === true
                                ? 'text-emerald-300'
                                : item.checked === false
                                  ? 'text-muted-rose'
                                  : 'text-parchment'
                            }`}
                          >
                            {item.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => onDiscard(player.id, instance.instanceId)}
                      className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-noir-surface border border-noir-border hover:border-red-400 font-semibold text-parchment cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-red-300" />
                      Na odrzucone
                    </button>
                    <button
                      type="button"
                      onClick={() => onAside(player.id, instance.instanceId)}
                      className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-noir-surface border border-noir-border hover:border-amber-400 font-semibold text-amber-200 cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      Odłóż na bok
                    </button>
                    <button
                      type="button"
                      onClick={() => onReturnToHand(player.id, instance.instanceId)}
                      className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-noir-surface border border-noir-border hover:border-sky-400 font-semibold text-sky-200 cursor-pointer"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      Cofnij na rękę (wyczyść)
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Stopka */}
        <div className="px-4 py-3 border-t border-noir-border bg-noir-panel/60 flex flex-wrap items-center justify-between gap-2 text-xs">
          <button
            type="button"
            disabled={resolvedCount === 0}
            onClick={onDiscardAllResolved}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-950/70 border border-red-600/80 hover:bg-red-900 disabled:opacity-40 text-red-100 font-semibold cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Odrzuć wszystkie rozpatrzone ({resolvedCount})
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-noir-surface border border-noir-border hover:border-crimson-500 text-parchment font-semibold cursor-pointer"
          >
            Zamknij
          </button>
        </div>
      </div>
    </div>
  )
}