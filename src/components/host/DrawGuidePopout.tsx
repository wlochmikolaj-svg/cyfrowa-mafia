import { useMemo, useState } from 'react'
import { ChevronRight, Layers, ListChecks } from 'lucide-react'
import type { CardDefinition, CardInstance, Player, RoleDefinition } from '../../types/game'
import { getRoleById } from '../../data/roles'

type PoolKind = 'impostor' | 'crewmate' | 'neutral' | 'common' | 'none'
type RoundMode = 'class' | 'common'
type PreviewOverride = 'auto' | 'class' | 'common'

interface DrawRecommendation {
  pool: PoolKind
  label: string
  note?: string
}

interface DrawGuidePopoutProps {
  round: number
  players: Player[]
  cardMap: Map<string, CardDefinition>
  asideCards?: CardInstance[]
  selectedPlayerId?: string | null
  onSelectPlayer?: (playerId: string) => void
}

const POOL_BADGE_CLASS: Record<PoolKind, string> = {
  impostor: 'bg-red-950/85 border-red-500/80 text-red-100',
  crewmate: 'bg-sky-950/85 border-sky-400/80 text-sky-100',
  neutral: 'bg-amber-950/85 border-amber-400/80 text-amber-100',
  common: 'bg-emerald-950/85 border-emerald-500/80 text-emerald-100',
  none: 'bg-noir-surface border-noir-border text-muted-rose',
}

function normalizeKey(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .trim()
}

function getRoleKeyword(role: RoleDefinition): string {
  return normalizeKey(role.name).split(/\s+/)[0] ?? ''
}

function cardMatchesNeutralRole(
  card: CardDefinition | undefined,
  roleKey: string,
): boolean {
  if (!card || card.category !== 'neutral' || !roleKey) return false
  return normalizeKey(card.name).includes(roleKey)
}

function resolveDrawTarget(
  player: Player,
  role: RoleDefinition | null | undefined,
  roundMode: RoundMode,
  cardMap: Map<string, CardDefinition>,
): DrawRecommendation {
  if (!role) {
    return { pool: 'none', label: 'Brak roli', note: 'Przypisz rolę w Lobby' }
  }

  if (role.faction === 'impostor') {
    return roundMode === 'class'
      ? { pool: 'impostor', label: 'Impostora' }
      : { pool: 'common', label: 'Wspólna' }
  }

  if (role.faction === 'crewmate') {
    return roundMode === 'class'
      ? { pool: 'crewmate', label: 'Crewmate' }
      : { pool: 'common', label: 'Wspólna' }
  }

  const roleKey = getRoleKeyword(role)
  const isTerrorist = role.id === 'terrorysta' || roleKey === 'terrorysta'
  if (isTerrorist) {
    return roundMode === 'class'
      ? {
          pool: 'impostor',
          label: 'Impostora',
          note: 'Zawsze w dni nieparzyste (karta 1× tylko na start)',
        }
      : {
          pool: 'common',
          label: 'Wspólna',
          note: 'Karta 1× tylko na start',
        }
  }

  const isDoubleAgent =
    role.triggersDoubleAgentRule === true ||
    role.id === 'podwojny-agent' ||
    roleKey === 'podwojny'

  const hasOwnOnHand = player.hand.some((c) =>
    cardMatchesNeutralRole(cardMap.get(c.cardId), roleKey),
  )
  const hasOwnInPlayed = player.playedCards.some((c) =>
    cardMatchesNeutralRole(cardMap.get(c.cardId), roleKey),
  )

  if (roundMode === 'common') {
    if (isDoubleAgent) {
      return {
        pool: 'common',
        label: 'Wspólna',
        note: 'Na zmianę z Impostora',
      }
    }
    return { pool: 'common', label: 'Wspólna' }
  }

  // Dni nieparzyste: pula klasowa (Patron, Pacyfista, Błazen, Nosiciel, Hipnotyzer, Podwójny agent)
  if (!hasOwnOnHand) {
    const playedTag = hasOwnInPlayed ? ' • ma w zagranych' : ''
    return {
      pool: 'neutral',
      label: 'Neutralna',
      note: `Karta klasy: ${role.name}${playedTag}`,
    }
  }

  if (isDoubleAgent) {
    return {
      pool: 'impostor',
      label: 'Impostora',
      note: 'Ma klasową; na zmianę → Impostora',
    }
  }

  return {
    pool: 'common',
    label: 'Wspólna',
    note: 'Ma już swoją kartę na ręce',
  }
}

export default function DrawGuidePopout({
  round,
  players,
  cardMap,
  selectedPlayerId = null,
  onSelectPlayer,
}: DrawGuidePopoutProps) {
  const [isOpen, setIsOpen] = useState(true)
  const [onlyAlive, setOnlyAlive] = useState(true)
  const [previewOverride, setPreviewOverride] = useState<PreviewOverride>('auto')

  const actualMode: RoundMode = round % 2 === 1 ? 'class' : 'common'
  const effectiveMode: RoundMode = previewOverride === 'auto' ? actualMode : previewOverride

  const rows = useMemo(() => {
    const filtered = onlyAlive ? players.filter((p) => p.status.alive) : players
    return filtered.map((player) => {
      const role = getRoleById(player.roleId)
      const rec = resolveDrawTarget(player, role, effectiveMode, cardMap)
      return { player, role, rec }
    })
  }, [players, onlyAlive, effectiveMode, cardMap])

  const counts = useMemo(() => {
    const acc = { impostor: 0, crewmate: 0, neutral: 0, common: 0 }
    for (const r of rows) {
      if (r.rec.pool !== 'none') acc[r.rec.pool] += 1
    }
    return acc
  }, [rows])

  const modeBadgeClass =
    effectiveMode === 'class'
      ? 'bg-amber-950/85 border-amber-400/80 text-amber-100'
      : 'bg-emerald-950/85 border-emerald-400/80 text-emerald-100'

  const modeShortLabel = effectiveMode === 'class' ? 'KLASOWE' : 'WSPÓLNE'

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        title="Pokaż ściągawkę dobierania kart"
        className="absolute top-2 right-2 z-20 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-noir-surface/95 backdrop-blur-md border border-noir-border hover:border-amber-400 text-xs shadow-xl cursor-pointer transition"
      >
        <ListChecks className="w-3.5 h-3.5 text-amber-300 shrink-0" />
        <span className="font-semibold text-parchment">Dobieranie</span>
        <span className={`px-1.5 py-0.2 rounded border text-[10px] font-bold ${modeBadgeClass}`}>
          {modeShortLabel}
        </span>
      </button>
    )
  }

  return (
    <aside className="absolute top-2 right-2 z-20 w-[268px] sm:w-[296px] max-h-[calc(100%-16px)] flex flex-col rounded-2xl bg-noir-surface/95 backdrop-blur-md border border-noir-border shadow-2xl overflow-hidden text-xs">
      {/* Nagłówek */}
      <div className="px-3 py-2 border-b border-noir-border bg-noir-panel/85 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 font-display font-bold text-xs text-parchment">
            <Layers className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="truncate">Dzień {round} — dobieranie</span>
          </div>
          <div className="text-[10px] text-muted-rose mt-0.5">
            {previewOverride === 'auto'
              ? effectiveMode === 'class'
                ? 'Nieparzysty dzień → karty klasowe'
                : 'Parzysty dzień → karty wspólne'
              : effectiveMode === 'class'
                ? 'Podgląd: pula klasowa'
                : 'Podgląd: pula wspólna'}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsOpen(false)}
          title="Schowaj panel"
          className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg bg-noir-surface border border-noir-border hover:border-amber-400 text-[10px] text-muted-rose hover:text-parchment cursor-pointer shrink-0"
        >
          <span>Schowaj</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Baner typu puli + przełącznik podglądu */}
      <div className="px-2.5 py-2 border-b border-noir-border/70 space-y-1.5 shrink-0">
        <div
          className={`w-full rounded-lg border px-2.5 py-1 text-center font-display font-bold text-[11px] tracking-wider ${modeBadgeClass}`}
        >
          {effectiveMode === 'class'
            ? 'W TEJ RUNDZIE: KARTY KLASOWE'
            : 'W TEJ RUNDZIE: KARTY WSPÓLNE'}
        </div>

        <div className="flex items-center gap-1 text-[10px]">
          <button
            type="button"
            onClick={() => setPreviewOverride('auto')}
            className={`flex-1 py-1 rounded-md border cursor-pointer ${
              previewOverride === 'auto'
                ? 'bg-crimson-600/35 border-crimson-500 text-parchment font-semibold'
                : 'bg-noir-panel border-noir-border text-muted-rose hover:text-parchment'
            }`}
          >
            Dzień {round}
          </button>
          <button
            type="button"
            onClick={() => setPreviewOverride('class')}
            className={`flex-1 py-1 rounded-md border cursor-pointer ${
              previewOverride === 'class'
                ? 'bg-amber-600/35 border-amber-400 text-amber-100 font-semibold'
                : 'bg-noir-panel border-noir-border text-muted-rose hover:text-parchment'
            }`}
          >
            Klasowa
          </button>
          <button
            type="button"
            onClick={() => setPreviewOverride('common')}
            className={`flex-1 py-1 rounded-md border cursor-pointer ${
              previewOverride === 'common'
                ? 'bg-emerald-600/35 border-emerald-400 text-emerald-100 font-semibold'
                : 'bg-noir-panel border-noir-border text-muted-rose hover:text-parchment'
            }`}
          >
            Wspólna
          </button>
        </div>

        {/* Liczniki kart do rozdania + filtr żywych */}
        <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] pt-0.5">
          <div className="flex flex-wrap items-center gap-1 font-semibold">
            {counts.impostor > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-red-950/80 border border-red-600/70 text-red-200">
                Imp: {counts.impostor}
              </span>
            )}
            {counts.crewmate > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-sky-950/80 border border-sky-600/70 text-sky-200">
                Crew: {counts.crewmate}
              </span>
            )}
            {counts.neutral > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-amber-950/80 border border-amber-500/70 text-amber-200">
                Neu: {counts.neutral}
              </span>
            )}
            {counts.common > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-600/70 text-emerald-200">
                Wsp: {counts.common}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setOnlyAlive((prev) => !prev)}
            className="px-1.5 py-0.5 rounded border border-noir-border bg-noir-panel text-muted-rose hover:text-parchment cursor-pointer"
          >
            {onlyAlive ? 'Tylko żywi' : 'Wszyscy'}
          </button>
        </div>
      </div>

      {/* Lista graczy */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {rows.length === 0 ? (
          <div className="py-5 text-center text-[11px] text-muted-rose">
            Brak graczy do wyświetlenia.
          </div>
        ) : (
          rows.map(({ player, role, rec }) => {
            const isSelected = selectedPlayerId === player.id
            return (
              <button
                key={player.id}
                type="button"
                onClick={() => onSelectPlayer?.(player.id)}
                className={`w-full text-left rounded-lg border px-2 py-1.5 transition cursor-pointer flex flex-col gap-0.5 ${
                  isSelected
                    ? 'bg-crimson-700/25 border-crimson-500'
                    : 'bg-noir-panel/90 border-noir-border hover:border-amber-400/70'
                } ${player.status.alive ? '' : 'opacity-55'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-semibold truncate text-[11px] ${
                      player.status.alive ? 'text-parchment' : 'line-through text-muted-rose'
                    }`}
                  >
                    #{player.seatIndex + 1} {player.nickname}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${POOL_BADGE_CLASS[rec.pool]}`}
                  >
                    {rec.label}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-[10px] text-muted-rose">
                  <span className="truncate">{role?.name ?? 'Brak roli'}</span>
                  <span className="shrink-0">Karty: {player.hand.length}</span>
                </div>

                {rec.note && (
                  <div className="text-[10px] text-amber-200/90 leading-tight">{rec.note}</div>
                )}
              </button>
            )
          })
        )}
      </div>
    </aside>
  )
}