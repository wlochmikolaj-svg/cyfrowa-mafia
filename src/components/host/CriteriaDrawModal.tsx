import { useMemo, useState } from 'react'
import {
  Check,
  Crosshair,
  Dices,
  RotateCcw,
  Scale,
  Send,
  Shuffle,
  UserMinus,
  Users,
  X,
} from 'lucide-react'
import type { Faction, Player, RoleDefinition } from '../../types/game'
import { FACTION_META } from '../table/tableUtils'
import { shuffle } from '../../utils/gameHelpers'

interface CriteriaDrawModalProps {
  players: Player[]
  roles: RoleDefinition[]
  onSendMessageToPlayer: (
    playerId: string,
    text: string,
    tone?: 'green' | 'red',
  ) => void
  onApplyDrawEffects: (
    tab: 'terrorist' | 'pacifist',
    pickedPlayerIds: string[],
  ) => void
  onClose: () => void
}

type DrawTab = 'terrorist' | 'pacifist'

interface DrawResult {
  tab: DrawTab
  picked: Player[]
  notPicked: Player[]
  excluded: Player[]
}

interface DrawHistoryItem {
  id: string
  tab: DrawTab
  time: string
  pickedNames: string[]
  notPickedNames: string[]
}

const DEFAULT_TERRORIST_PICKED_MSG = 'Zostałeś wysadzony przez terrorystę'
const DEFAULT_TERRORIST_SAFE_MSG = 'Uniknąłeś wybuchu terrorysty'
const DEFAULT_PACIFIST_PICKED_MSG = 'Dzisiaj masz podwójny głos na głosowaniu'

function formatPlayerLabel(player: Player): string {
  return `${player.nickname} (#${player.seatIndex + 1})`
}

export default function CriteriaDrawModal({
  players,
  roles,
  onSendMessageToPlayer,
  onApplyDrawEffects,
  onClose,
}: CriteriaDrawModalProps) {
  const [tab, setTab] = useState<DrawTab>('terrorist')
  const [onlyAlive, setOnlyAlive] = useState(true)
  const [factionFilter, setFactionFilter] = useState<Faction | 'all'>('all')

  // Osobne listy wykluczeń dla obu trybów
  const [terroristExcludedIds, setTerroristExcludedIds] = useState<string[]>([])
  const [pacifistExcludedIds, setPacifistExcludedIds] = useState<string[]>(() =>
    players.filter((p) => p.roleId === 'pacyfista').map((p) => p.id),
  )

  // Liczba losowanych osób
  const [terroristCount, setTerroristCount] = useState(1)
  const [pacifistUseHalf, setPacifistUseHalf] = useState(true)
  const [pacifistCustomCount, setPacifistCustomCount] = useState(1)

  // Wynik i wysyłka komunikatów
  const [lastResult, setLastResult] = useState<DrawResult | null>(null)
  const [editPickedText, setEditPickedText] = useState('')
  const [editSafeText, setEditSafeText] = useState('')
  const [sentAuto, setSentAuto] = useState(false)
  const [sentCustom, setSentCustom] = useState(false)
  const [history, setHistory] = useState<DrawHistoryItem[]>([])

  const roleMap = useMemo(() => {
    const map = new Map<string, RoleDefinition>()
    for (const r of roles) map.set(r.id, r)
    return map
  }, [roles])

  const sortedPlayers = useMemo(
    () => players.slice().sort((a, b) => a.seatIndex - b.seatIndex),
    [players],
  )

  const aliveCount = useMemo(
    () => players.filter((p) => p.status.alive).length,
    [players],
  )

  const activeExcludedIds = tab === 'terrorist' ? terroristExcludedIds : pacifistExcludedIds
  const setActiveExcludedIds =
    tab === 'terrorist' ? setTerroristExcludedIds : setPacifistExcludedIds

  const filteredPlayers = useMemo(() => {
    return sortedPlayers.filter((p) => {
      if (onlyAlive && !p.status.alive) return false
      if (factionFilter !== 'all') {
        const faction = p.roleId ? roleMap.get(p.roleId)?.faction : undefined
        if (faction !== factionFilter) return false
      }
      return true
    })
  }, [sortedPlayers, onlyAlive, factionFilter, roleMap])

  const candidatePlayers = useMemo(
    () => filteredPlayers.filter((p) => !activeExcludedIds.includes(p.id)),
    [filteredPlayers, activeExcludedIds],
  )

  const excludedPlayers = useMemo(
    () => filteredPlayers.filter((p) => activeExcludedIds.includes(p.id)),
    [filteredPlayers, activeExcludedIds],
  )

  const halfUpCount = Math.max(1, Math.ceil(candidatePlayers.length / 2))
  const maxDrawCount = Math.max(1, candidatePlayers.length)

  const effectiveDrawCount =
    candidatePlayers.length === 0
      ? 0
      : tab === 'pacifist' && pacifistUseHalf
        ? halfUpCount
        : Math.max(
            1,
            Math.min(
              tab === 'terrorist' ? terroristCount : pacifistCustomCount,
              maxDrawCount,
            ),
          )

  const switchTab = (nextTab: DrawTab) => {
    if (nextTab === tab) return
    setTab(nextTab)
    setLastResult(null)
    setEditPickedText('')
    setEditSafeText('')
    setSentAuto(false)
    setSentCustom(false)
  }

  const toggleExcluded = (playerId: string) => {
    setActiveExcludedIds((prev) =>
      prev.includes(playerId) ? prev.filter((id) => id !== playerId) : [...prev, playerId],
    )
  }

  const resetExclusions = () => {
    if (tab === 'terrorist') {
      setTerroristExcludedIds([])
    } else {
      setPacifistExcludedIds(
        sortedPlayers.filter((p) => p.roleId === 'pacyfista').map((p) => p.id),
      )
    }
  }

  const handleDraw = () => {
    if (candidatePlayers.length === 0) return

    const count = Math.max(1, Math.min(effectiveDrawCount, candidatePlayers.length))
    const shuffled = shuffle(candidatePlayers)
    const picked = shuffled.slice(0, count).sort((a, b) => a.seatIndex - b.seatIndex)
    const notPicked = shuffled.slice(count).sort((a, b) => a.seatIndex - b.seatIndex)
    const excluded = [...excludedPlayers]

    const time = new Date().toLocaleTimeString('pl-PL', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })

    setEditPickedText(
      tab === 'terrorist' ? DEFAULT_TERRORIST_PICKED_MSG : DEFAULT_PACIFIST_PICKED_MSG,
    )
    setEditSafeText(tab === 'terrorist' ? DEFAULT_TERRORIST_SAFE_MSG : '')
    setSentAuto(false)
    setSentCustom(false)
    setLastResult({ tab, picked, notPicked, excluded })

    setHistory((prev) =>
      [
        {
          id: `${Date.now()}-${Math.random()}`,
          tab,
          time,
          pickedNames: picked.map((p) => p.nickname),
          notPickedNames: notPicked.map((p) => p.nickname),
        },
        ...prev,
      ].slice(0, 10),
    )
  }

  const handleSendAuto = () => {
    if (!lastResult || sentAuto) return
    const pickedIds = lastResult.picked.map((p) => p.id)

    if (lastResult.tab === 'terrorist') {
      for (const p of lastResult.picked) {
        onSendMessageToPlayer(p.id, DEFAULT_TERRORIST_PICKED_MSG, 'red')
      }
      for (const p of lastResult.notPicked) {
        onSendMessageToPlayer(p.id, DEFAULT_TERRORIST_SAFE_MSG, 'green')
      }
      if (pickedIds.length > 0) {
        onApplyDrawEffects('terrorist', pickedIds)
      }
    } else {
      for (const p of lastResult.picked) {
        onSendMessageToPlayer(p.id, DEFAULT_PACIFIST_PICKED_MSG, 'green')
      }
      if (pickedIds.length > 0) {
        onApplyDrawEffects('pacifist', pickedIds)
      }
    }
    setSentAuto(true)
  }

  const handleSendCustom = () => {
    if (!lastResult) return
    let sentAny = false

    if (lastResult.tab === 'terrorist') {
      const pickedMsg = editPickedText.trim()
      const safeMsg = editSafeText.trim()
      if (pickedMsg && lastResult.picked.length > 0) {
        for (const p of lastResult.picked) {
          onSendMessageToPlayer(p.id, pickedMsg, 'red')
        }
        onApplyDrawEffects(
          'terrorist',
          lastResult.picked.map((p) => p.id),
        )
        sentAny = true
      }
      if (safeMsg && lastResult.notPicked.length > 0) {
        for (const p of lastResult.notPicked) {
          onSendMessageToPlayer(p.id, safeMsg, 'green')
        }
        sentAny = true
      }
    } else {
      const pickedMsg = editPickedText.trim()
      if (pickedMsg && lastResult.picked.length > 0) {
        for (const p of lastResult.picked) {
          onSendMessageToPlayer(p.id, pickedMsg, 'green')
        }
        onApplyDrawEffects(
          'pacifist',
          lastResult.picked.map((p) => p.id),
        )
        sentAny = true
      }
    }

    if (sentAny) {
      setSentCustom(true)
      window.setTimeout(() => setSentCustom(false), 2000)
    }
  }

  const isTerrorist = tab === 'terrorist'
  const canSendCustom =
    lastResult !== null &&
    (lastResult.tab === 'terrorist'
      ? (Boolean(editPickedText.trim()) && lastResult.picked.length > 0) ||
        (Boolean(editSafeText.trim()) && lastResult.notPicked.length > 0)
      : Boolean(editPickedText.trim()) && lastResult.picked.length > 0)

  return (
    <div
      className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-noir-surface border border-noir-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Nagłówek */}
        <div className="px-4 py-3 border-b border-noir-border bg-noir-panel flex items-center justify-between">
          <div className="flex items-center gap-2 font-display font-bold text-base">
            <Dices className="w-5 h-5 text-crimson-500" />
            Losowanie (Terrorysta i Pacyfista)
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-noir-border hover:border-crimson-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {/* Zakładki */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => switchTab('terrorist')}
              className={`py-2.5 px-3 rounded-xl border font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition ${
                isTerrorist
                  ? 'bg-red-900/55 border-red-400 text-red-50 shadow'
                  : 'bg-noir-panel border-noir-border text-muted-rose hover:text-parchment'
              }`}
            >
              <Crosshair className="w-4 h-4" />
              Ofiary Terrorysty
            </button>
            <button
              type="button"
              onClick={() => switchTab('pacifist')}
              className={`py-2.5 px-3 rounded-xl border font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition ${
                !isTerrorist
                  ? 'bg-amber-900/50 border-amber-400 text-amber-50 shadow'
                  : 'bg-noir-panel border-noir-border text-muted-rose hover:text-parchment'
              }`}
            >
              <Scale className="w-4 h-4" />
              Pacyfista (podwójny głos)
            </button>
          </div>

          {/* Krok 1: Filtry i pula losowania */}
          <div className="bg-noir-panel border border-noir-border rounded-xl p-3.5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyAlive}
                    onChange={(e) => setOnlyAlive(e.target.checked)}
                    className="accent-crimson-600"
                  />
                  <span>Tylko żywi ({aliveCount})</span>
                </label>

                <label className="inline-flex items-center gap-1.5">
                  <span className="text-muted-rose">Frakcja:</span>
                  <select
                    value={factionFilter}
                    onChange={(e) => setFactionFilter(e.target.value as Faction | 'all')}
                    className="px-2 py-1 rounded bg-noir-surface border border-noir-border focus:outline-none"
                  >
                    <option value="all">Wszystkie</option>
                    <option value="impostor">Impostor</option>
                    <option value="crewmate">Crewmate</option>
                    <option value="neutral">Neutralny</option>
                  </select>
                </label>
              </div>

              <button
                type="button"
                onClick={resetExclusions}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-noir-surface border border-noir-border hover:border-crimson-500 text-[11px] text-muted-rose hover:text-parchment cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                {isTerrorist ? 'Przywróć wszystkich' : 'Domyślne (bez Pacyfisty)'}
              </button>
            </div>

            <div className="text-[11px] text-muted-rose bg-noir-bg/55 border border-noir-border/60 rounded-lg px-2.5 py-1.5">
              {isTerrorist
                ? 'Terrorysta domyślnie zostaje w puli (zgodnie z zasadami może trafić również na siebie). Kliknij gracza, aby przenieść go do wykluczonych.'
                : 'Pacyfista jest domyślnie przeniesiony do wykluczonych (nie może sam dostać podwójnego głosu). Kliknij gracza, aby zmienić jego status.'}
            </div>

            {/* Pula biorąca udział */}
            <div className="rounded-xl border border-emerald-700/50 bg-emerald-950/20 p-2.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-200">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  Biorą udział w losowaniu
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-900/70 border border-emerald-600/60">
                  {candidatePlayers.length} os.
                </span>
              </div>

              {candidatePlayers.length === 0 ? (
                <div className="text-[11px] text-muted-rose py-1">
                  Brak graczy w puli losowania.
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {candidatePlayers.map((p) => {
                    const role = p.roleId ? roleMap.get(p.roleId) : undefined
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleExcluded(p.id)}
                        title="Kliknij, aby wykluczyć z losowania"
                        className="px-2.5 py-1 rounded-lg border border-emerald-600/50 bg-noir-surface hover:border-red-400 hover:bg-red-950/35 text-parchment transition cursor-pointer inline-flex items-center gap-1.5"
                      >
                        {role && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${FACTION_META[role.faction].dotClass}`}
                          />
                        )}
                        <span className="font-medium">{p.nickname}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Wykluczeni */}
            <div className="rounded-xl border border-noir-border/80 bg-noir-bg/50 p-2.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold text-muted-rose">
                <span className="inline-flex items-center gap-1.5">
                  <UserMinus className="w-3.5 h-3.5" />
                  Wykluczeni (nie biorą udziału)
                </span>
                <span className="px-2 py-0.5 rounded-full bg-noir-surface border border-noir-border">
                  {excludedPlayers.length} os.
                </span>
              </div>

              {excludedPlayers.length === 0 ? (
                <div className="text-[11px] text-muted-rose/70 py-0.5">
                  Brak wykluczonych graczy.
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {excludedPlayers.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleExcluded(p.id)}
                      title="Kliknij, aby przywrócić do losowania"
                      className="px-2.5 py-1 rounded-lg border border-noir-border/60 bg-noir-panel/60 hover:border-emerald-500 text-muted-rose hover:text-emerald-100 line-through transition cursor-pointer"
                    >
                      {p.nickname}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Liczba wyników */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-noir-border/60">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-muted-rose">
                  {isTerrorist ? 'Liczba ofiar do wylosowania:' : 'Liczba osób z podwójnym głosem:'}
                </span>

                <input
                  type="number"
                  min={1}
                  max={maxDrawCount}
                  value={effectiveDrawCount || 1}
                  onChange={(e) => {
                    const val = Math.max(1, Number(e.target.value) || 1)
                    if (isTerrorist) {
                      setTerroristCount(val)
                    } else {
                      setPacifistUseHalf(false)
                      setPacifistCustomCount(val)
                    }
                  }}
                  className="w-12 px-1.5 py-1 rounded-lg bg-noir-surface border border-noir-border text-center font-bold focus:outline-none focus:border-crimson-500"
                />

                {isTerrorist ? (
                  <div className="inline-flex items-center gap-1">
                    {[1, 2, 3].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setTerroristCount(preset)}
                        className={`px-2 py-1 rounded-lg border cursor-pointer ${
                          effectiveDrawCount === preset
                            ? 'bg-red-700/60 border-red-400 text-white font-semibold'
                            : 'bg-noir-surface border-noir-border hover:border-red-400 text-muted-rose'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPacifistUseHalf(true)}
                    className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                      pacifistUseHalf
                        ? 'bg-amber-700/55 border-amber-400 text-amber-50 font-semibold'
                        : 'bg-noir-surface border-noir-border hover:border-amber-400 text-muted-rose'
                    }`}
                  >
                    Połowa (↑) = {halfUpCount} os.
                  </button>
                )}
              </div>
            </div>

            {!isTerrorist && (
              <div className="text-[11px] text-amber-200/85">
                Standardowo losowana jest połowa puli zaokrąglona w górę. Dodatkową 1 osobę Pacyfista
                wskazuje ręcznie.
              </div>
            )}

            <button
              type="button"
              disabled={candidatePlayers.length === 0}
              onClick={handleDraw}
              className={`w-full py-2.5 rounded-xl disabled:opacity-40 font-display font-bold tracking-wider text-xs inline-flex items-center justify-center gap-2 cursor-pointer shadow ${
                isTerrorist
                  ? 'bg-red-700 hover:bg-red-600 text-white'
                  : 'bg-amber-600 hover:bg-amber-500 text-noir-bg'
              }`}
            >
              <Shuffle className="w-4 h-4" />
              {isTerrorist
                ? `Losuj ofiary Terrorysty (${effectiveDrawCount} os.)`
                : `Losuj podwójny głos (${effectiveDrawCount} os.)`}
            </button>
          </div>

          {/* Krok 2: Wynik i automatyczna wysyłka */}
          {lastResult && (
            <div
              className={`rounded-xl border p-3.5 space-y-3 ${
                lastResult.tab === 'terrorist'
                  ? 'border-red-500/70 bg-red-950/25'
                  : 'border-amber-400/70 bg-amber-950/25'
              }`}
            >
              <div className="text-xs font-display font-bold uppercase tracking-wider flex items-center gap-1.5">
                {lastResult.tab === 'terrorist' ? (
                  <Crosshair className="w-4 h-4 text-red-400" />
                ) : (
                  <Scale className="w-4 h-4 text-amber-300" />
                )}
                <span>
                  {lastResult.tab === 'terrorist'
                    ? 'Wynik losowania — Ofiary Terrorysty'
                    : 'Wynik losowania — Podwójny głos (Pacyfista)'}
                </span>
              </div>

              {/* Jednoznacznie podpisane listy */}
              <div className="space-y-2 text-xs">
                <div className="rounded-lg border border-noir-border/80 bg-noir-bg/65 p-2.5 space-y-1.5">
                  <div
                    className={`text-[11px] font-bold uppercase tracking-wide ${
                      lastResult.tab === 'terrorist' ? 'text-red-300' : 'text-emerald-300'
                    }`}
                  >
                    Wylosowani ({lastResult.picked.length} os.):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {lastResult.picked.map((p) => (
                      <span
                        key={p.id}
                        className={`px-2.5 py-1 rounded-lg border font-bold text-white ${
                          lastResult.tab === 'terrorist'
                            ? 'bg-red-700/70 border-red-400'
                            : 'bg-emerald-700/65 border-emerald-400'
                        }`}
                      >
                        {formatPlayerLabel(p)}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-noir-border/60 bg-noir-bg/45 p-2.5 space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-rose">
                    Niewylosowani z puli ({lastResult.notPicked.length} os.)
                    {lastResult.tab === 'pacifist' ? ' — bez komunikatu' : ''}:
                  </div>
                  {lastResult.notPicked.length === 0 ? (
                    <div className="text-[11px] text-muted-rose/75">
                      Wszyscy z puli zostali wylosowani.
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {lastResult.notPicked.map((p) => (
                        <span
                          key={p.id}
                          className={`px-2 py-0.5 rounded-lg border ${
                            lastResult.tab === 'terrorist'
                              ? 'border-emerald-700/60 bg-emerald-950/35 text-emerald-100'
                              : 'border-noir-border bg-noir-panel text-muted-rose'
                          }`}
                        >
                          {p.nickname}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {lastResult.excluded.length > 0 && (
                  <div className="text-[11px] text-muted-rose px-1">
                    Wykluczeni przed losowaniem ({lastResult.excluded.length} os., bez komunikatu):{' '}
                    <span className="line-through">
                      {lastResult.excluded.map((p) => p.nickname).join(', ')}
                    </span>
                  </div>
                )}
              </div>

              {/* Podgląd domyślnych komunikatów + przycisk automatycznej wysyłki */}
              <div className="rounded-xl border border-noir-border/80 bg-noir-bg/60 p-3 space-y-2.5 text-xs">
                {lastResult.tab === 'terrorist' ? (
                  <div className="space-y-1.5 text-[11px]">
                    <div className="flex items-start gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-500 mt-1 shrink-0" />
                      <span>
                        <strong className="text-red-200">
                          Wylosowani ({lastResult.picked.length} os.):
                        </strong>{' '}
                        „{DEFAULT_TERRORIST_PICKED_MSG}”{' '}
                        <span className="text-red-300 font-semibold">(+ automatyczna śmierć)</span>
                      </span>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 mt-1 shrink-0" />
                      <span>
                        <strong className="text-emerald-200">
                          Niewylosowani ({lastResult.notPicked.length} os.):
                        </strong>{' '}
                        „{DEFAULT_TERRORIST_SAFE_MSG}”
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5 text-[11px]">
                    <div className="flex items-start gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 mt-1 shrink-0" />
                      <span>
                        <strong className="text-emerald-200">
                          Wylosowani ({lastResult.picked.length} os.):
                        </strong>{' '}
                        „{DEFAULT_PACIFIST_PICKED_MSG}”{' '}
                        <span className="text-amber-300 font-semibold">
                          (+ status „Podwójny głos”)
                        </span>
                      </span>
                    </div>
                    <div className="text-muted-rose pl-4">
                      Niewylosowani ({lastResult.notPicked.length} os.): brak komunikatu.
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={sentAuto}
                  onClick={handleSendAuto}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-900/60 disabled:border disabled:border-emerald-500/50 text-white font-display font-bold tracking-wider text-xs inline-flex items-center justify-center gap-2 cursor-pointer transition shadow"
                >
                  {sentAuto ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-200" />
                      {lastResult.tab === 'terrorist'
                        ? 'Wysłano komunikaty i oznaczono ofiary jako martwe'
                        : 'Wysłano komunikaty i nadano status „Podwójny głos”'}
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      Wyślij odpowiednie do wszystkich
                    </>
                  )}
                </button>
              </div>

              {/* Opcjonalna edycja treści poniżej */}
              <div className="pt-2 border-t border-noir-border/60 space-y-2.5 text-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-rose">
                  Chcesz zmienić treść? Edytuj poniżej i kliknij „Wyślij”
                </div>

                {lastResult.tab === 'terrorist' ? (
                  <div className="space-y-2">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-red-300 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-red-500" />
                        Dla wylosowanych — czerwone tło, oznacza jako martwych ({lastResult.picked.length} os.)
                      </label>
                      <textarea
                        rows={2}
                        value={editPickedText}
                        onChange={(e) => setEditPickedText(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-noir-bg/85 border border-red-600/60 focus:border-red-400 focus:outline-none text-xs resize-y"
                      />
                    </div>

                    {lastResult.notPicked.length > 0 && (
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                          Dla niewylosowanych — zielone tło ({lastResult.notPicked.length} os.)
                        </label>
                        <textarea
                          rows={2}
                          value={editSafeText}
                          onChange={(e) => setEditSafeText(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-noir-bg/85 border border-emerald-600/60 focus:border-emerald-400 focus:outline-none text-xs resize-y"
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      Dla wylosowanych — zielone tło, nadaje „Podwójny głos” ({lastResult.picked.length} os.)
                    </label>
                    <textarea
                      rows={2}
                      value={editPickedText}
                      onChange={(e) => setEditPickedText(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-noir-bg/85 border border-emerald-600/60 focus:border-emerald-400 focus:outline-none text-xs resize-y"
                    />
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!canSendCustom}
                    onClick={handleSendCustom}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-noir-panel border border-crimson-500/80 hover:bg-crimson-600 hover:text-white disabled:opacity-40 text-xs font-semibold cursor-pointer transition"
                  >
                    {sentCustom ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-300" />
                        Wysłano
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        Wyślij
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Historia */}
          {history.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] uppercase tracking-wider text-muted-rose">
                Historia losowań
              </div>
              <div className="bg-noir-bg border border-noir-border rounded-xl p-2.5 max-h-40 overflow-y-auto space-y-2 text-[11px]">
                {history.map((h) => (
                  <div
                    key={h.id}
                    className="border-b border-noir-border/50 last:border-b-0 pb-1.5 last:pb-0 space-y-0.5"
                  >
                    <div className="flex items-center justify-between text-muted-rose">
                      <span
                        className={`font-semibold ${
                          h.tab === 'terrorist' ? 'text-red-300' : 'text-amber-300'
                        }`}
                      >
                        {h.tab === 'terrorist' ? 'Terrorysta' : 'Pacyfista'}
                      </span>
                      <span className="font-mono">{h.time}</span>
                    </div>
                    <div>
                      <span className="text-muted-rose">Wylosowani: </span>
                      <span className="font-semibold text-parchment">
                        {h.pickedNames.join(', ')}
                      </span>
                    </div>
                    {h.notPickedNames.length > 0 && (
                      <div className="text-muted-rose">
                        Niewylosowani: {h.notPickedNames.join(', ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}