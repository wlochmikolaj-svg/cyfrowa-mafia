import { useMemo, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  AlertTriangle,
  Archive,
  Biohazard,
  Brain,
  Crown,
  Dices,
  Eye,
  Flag,
  HeartHandshake,
  HeartPulse,
  Layers,
  MicOff,
  Minus,
  Move,
  Plus,
  QrCode,
  RotateCcw,
  Scale,
  Send,
  Settings,
  Shield,
  Shuffle,
  Skull,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import type {
  CardDefinition,
  CardInstance,
  DeckCategory,
  GameState,
  GameSummary,
  Player,
  PlayerStatus,
  RectSideCounts,
} from '../../types/game'
import { CARD_CATEGORIES } from '../../data/cardCategories'
import { GAME_ROLES, getRoleById } from '../../data/roles'
import { FACTION_META } from '../table/tableUtils'
import GameTable, { type MoveInsertTarget } from '../table/GameTable'
import CardViewer from '../shared/CardViewer'
import CriteriaDrawModal from './CriteriaDrawModal'
import PlayedCardsModal from './PlayedCardsModal'
import DrawGuidePopout from './DrawGuidePopout'
import EndGameModal from './EndGameModal'
import PlayerStatusBadges from '../player/PlayerStatusBadges'
import { DECK_CATEGORIES, summarizeCardValues } from '../../utils/gameHelpers'
import { buildJoinUrl } from '../../network/peerService'

interface HostGameProps {
  gameState: GameState
  roomCode: string
  cardsCatalog: CardDefinition[]
  rectSideCounts: RectSideCounts
  onOpenSetup: () => void
  onResetGame: () => void
  onChangeRound: (delta: number) => void
  onMoveInsert: (sourceSeat: number, target: MoveInsertTarget) => void
  onUpdatePlayerRole: (playerId: string, roleId: string | null) => void
  onTogglePlayerStatus: (playerId: string, key: keyof PlayerStatus) => void
  onSendMessage: (playerId: string, text: string, tone?: 'green' | 'red') => void
  onApplyDrawEffects: (
    tab: 'terrorist' | 'pacifist',
    pickedPlayerIds: string[],
  ) => void
  onDrawRandomCardToPlayer: (playerId: string, category: DeckCategory) => void
  onGiveSpecificCardToPlayer: (playerId: string, cardId: string) => void
  onMoveCardToDiscard: (playerId: string, instanceId: string, from: 'hand' | 'played') => void
  onMoveCardToAside: (playerId: string, instanceId: string, from: 'hand' | 'played') => void
  onShuffleDiscardIntoDeck: (category: DeckCategory) => void
  onReturnAsideCardToDeck: (instanceId: string) => void
  onGiveAsideCardToPlayer: (instanceId: string, playerId: string) => void
  onMoveAsideCardToDiscard: (instanceId: string) => void
  onRebuildDecks: () => void
  onAssignPatronTarget: (patronId: string, targetId: string | null) => void
  onRandomizePatronTarget: (patronId: string) => void
  onReturnCardToHand: (playerId: string, instanceId: string) => void
  onFinishGame: (summary: GameSummary) => void
}

type LeftTab = 'deck' | 'discard' | 'aside'

const PHASE_LABELS = [
  'Użycie kart',
  'Rozpatrzenie (1–5)',
  'Dobranie kart',
  'Dyskusja i głos',
]

export default function HostGame({
  gameState,
  roomCode,
  cardsCatalog,
  rectSideCounts,
  onOpenSetup,
  onResetGame,
  onChangeRound,
  onMoveInsert,
  onUpdatePlayerRole,
  onTogglePlayerStatus,
  onSendMessage,
  onDrawRandomCardToPlayer,
  onGiveSpecificCardToPlayer,
  onMoveCardToDiscard,
  onMoveCardToAside,
  onShuffleDiscardIntoDeck,
  onReturnAsideCardToDeck,
  onGiveAsideCardToPlayer,
  onMoveAsideCardToDiscard,
  onApplyDrawEffects,
  onRebuildDecks,
  onAssignPatronTarget,
  onRandomizePatronTarget,
  onReturnCardToHand,
  onFinishGame,
}: HostGameProps) {
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(
    () => gameState.players[0]?.id ?? null,
  )
  const [leftTab, setLeftTab] = useState<LeftTab>('deck')
  const [expandedCat, setExpandedCat] = useState<DeckCategory | null>(null)
  const [drawCategory, setDrawCategory] = useState<DeckCategory>('common')
  const [specificCardId, setSpecificCardId] = useState<string>('')
  const [msgText, setMsgText] = useState('')
  const [moveMode, setMoveMode] = useState(false)
  const [sourceSeat, setSourceSeat] = useState<number | null>(null)
  const [activePhaseHint, setActivePhaseHint] = useState(0)
  const [showCriteriaModal, setShowCriteriaModal] = useState(false)
  const [showQrModal, setShowQrModal] = useState(false)
  const [asideTargetPlayerId, setAsideTargetPlayerId] = useState<string>('')
  const [inspectCard, setInspectCard] = useState<{
    card: CardDefinition
    instance: CardInstance
  } | null>(null)
  const [votes, setVotes] = useState<Record<string, number>>({})
  const [showVotePanel, setShowVotePanel] = useState(false)
  const [showPlayedModal, setShowPlayedModal] = useState(false)
  const [showEndGameModal, setShowEndGameModal] = useState(false)
  const [resolvedPlayedIds, setResolvedPlayedIds] = useState<string[]>([])

  const cardMap = useMemo(() => {
    const map = new Map<string, CardDefinition>()
    for (const c of cardsCatalog) map.set(c.id, c)
    return map
  }, [cardsCatalog])

  const sortedPlayers = useMemo(
    () => gameState.players.slice().sort((a, b) => a.seatIndex - b.seatIndex),
    [gameState.players],
  )

  const selectedPlayer = useMemo(
    () => gameState.players.find((p) => p.id === selectedPlayerId) ?? null,
    [gameState.players, selectedPlayerId],
  )

  const selectedRole = selectedPlayer ? getRoleById(selectedPlayer.roleId) : null

  const playersWithPlayedCards = useMemo(
    () => sortedPlayers.filter((p) => p.playedCards.length > 0),
    [sortedPlayers],
  )

  const totalPlayedPending = useMemo(
    () => playersWithPlayedCards.reduce((sum, p) => sum + p.playedCards.length, 0),
    [playersWithPlayedCards],
  )

  const onlineCount = useMemo(
    () => gameState.players.filter((p) => p.connected).length,
    [gameState.players],
  )

  const patronsMissingWard = useMemo(
    () =>
      sortedPlayers.filter(
        (p) =>
          p.roleId === 'patron' &&
          (!p.patronTargetId ||
            !gameState.players.some(
              (t) => t.id === p.patronTargetId && t.id !== p.id,
            )),
      ),
    [sortedPlayers, gameState.players],
  )

  const selectedPatronWard = useMemo(() => {
    if (!selectedPlayer || selectedPlayer.roleId !== 'patron' || !selectedPlayer.patronTargetId) {
      return null
    }
    return gameState.players.find((p) => p.id === selectedPlayer.patronTargetId) ?? null
  }, [selectedPlayer, gameState.players])

  const patronOfSelectedPlayer = useMemo(() => {
    if (!selectedPlayer) return null
    return (
      sortedPlayers.find(
        (p) => p.roleId === 'patron' && p.patronTargetId === selectedPlayer.id,
      ) ?? null
    )
  }, [selectedPlayer, sortedPlayers])

  const toggleResolvedPlayed = (instanceId: string) => {
    setResolvedPlayedIds((prev) =>
      prev.includes(instanceId) ? prev.filter((id) => id !== instanceId) : [...prev, instanceId],
    )
  }

  const handleDiscardPlayed = (playerId: string, instanceId: string) => {
    setResolvedPlayedIds((prev) => prev.filter((id) => id !== instanceId))
    onMoveCardToDiscard(playerId, instanceId, 'played')
  }

  const handleAsidePlayed = (playerId: string, instanceId: string) => {
    setResolvedPlayedIds((prev) => prev.filter((id) => id !== instanceId))
    onMoveCardToAside(playerId, instanceId, 'played')
  }

  const handleReturnPlayedToHand = (playerId: string, instanceId: string) => {
    setResolvedPlayedIds((prev) => prev.filter((id) => id !== instanceId))
    onReturnCardToHand(playerId, instanceId)
  }

  const handleDiscardAllResolved = () => {
    const resolvedSet = new Set(resolvedPlayedIds)
    for (const p of gameState.players) {
      for (const inst of p.playedCards) {
        if (resolvedSet.has(inst.instanceId)) {
          onMoveCardToDiscard(p.id, inst.instanceId, 'played')
        }
      }
    }
    setResolvedPlayedIds([])
  }

  const adjustVotes = (playerId: string, delta: number) => {
    setVotes((prev) => {
      const next = Math.max(0, (prev[playerId] ?? 0) + delta)
      return { ...prev, [playerId]: next }
    })
  }

  const resetAllVotes = () => {
    setVotes({})
  }

  const voteStats = useMemo(() => {
    let total = 0
    let max = 0
    for (const p of sortedPlayers) {
      const count = votes[p.id] ?? 0
      total += count
      if (count > max) max = count
    }
    const leaders =
      max > 0 ? sortedPlayers.filter((p) => (votes[p.id] ?? 0) === max) : []
    return { total, max, leaders }
  }, [sortedPlayers, votes])

  const handleSendMsgSubmit = () => {
    if (!selectedPlayer || !msgText.trim()) return
    onSendMessage(selectedPlayer.id, msgText.trim())
    setMsgText('')
  }

  const renderCardEntry = (
    player: Player,
    inst: CardInstance,
    from: 'hand' | 'played',
  ) => {
    const card = cardMap.get(inst.cardId)
    const meta = card ? CARD_CATEGORIES[card.category] : CARD_CATEGORIES.common
    const summary = summarizeCardValues(card, inst.values)

    return (
      <div
        key={inst.instanceId}
        className={`rounded-xl border p-2.5 space-y-2 text-xs ${
          from === 'played'
            ? 'bg-crimson-700/20 border-crimson-500/70'
            : 'bg-noir-surface border-noir-border'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="font-semibold flex items-center gap-1.5 flex-wrap">
              <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`} />
              <span className="truncate">{card?.name ?? `Nieznana karta (${inst.cardId})`}</span>
              {card?.power !== undefined && (
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-noir-bg border border-noir-border">
                  {card.power}
                </span>
              )}
              {card?.isSecret && <span title="Ukryty efekt">🤫</span>}
              {card?.isOneTime && (
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-950/70 border border-amber-600/60 text-amber-200">
                  1×
                </span>
              )}
            </div>
            <div className="text-[10px] text-muted-rose mt-0.5">{meta.shortLabel}</div>
          </div>

          {card && (
            <button
              type="button"
              onClick={() => setInspectCard({ card, instance: inst })}
              title="Podgląd karty z wpisanymi polami"
              className="p-1.5 rounded-lg bg-noir-panel border border-noir-border hover:border-crimson-500 cursor-pointer shrink-0"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {summary.length > 0 && (
          <div className="bg-noir-bg/65 border border-noir-border/70 rounded-lg px-2 py-1.5 space-y-0.5 text-[11px]">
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

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() =>
              from === 'played'
                ? handleDiscardPlayed(player.id, inst.instanceId)
                : onMoveCardToDiscard(player.id, inst.instanceId, from)
            }
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-noir-panel border border-noir-border hover:border-red-400 text-[11px] font-semibold text-parchment cursor-pointer"
          >
            <Trash2 className="w-3 h-3 text-red-300" />
            Na odrzucone
          </button>
          <button
            type="button"
            onClick={() =>
              from === 'played'
                ? handleAsidePlayed(player.id, inst.instanceId)
                : onMoveCardToAside(player.id, inst.instanceId, from)
            }
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-noir-panel border border-noir-border hover:border-amber-400 text-[11px] font-semibold text-amber-200 cursor-pointer"
          >
            <Archive className="w-3 h-3" />
            Odłóż na bok
          </button>
          {from === 'played' && (
            <button
              type="button"
              onClick={() => handleReturnPlayedToHand(player.id, inst.instanceId)}
              className="col-span-2 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-noir-panel border border-noir-border hover:border-sky-400 text-[11px] font-semibold text-sky-200 cursor-pointer"
            >
              <Undo2 className="w-3 h-3" />
              Cofnij na rękę (wyczyść pola)
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-noir-bg text-parchment p-2.5 sm:p-3 flex flex-col gap-2.5">
      {/* Stały 2-wierszowy nagłówek */}
      <header className="bg-noir-surface border border-noir-border rounded-xl px-3 py-2 flex flex-col gap-2 shrink-0">
        <div className="flex items-center justify-between gap-2 h-9">
          <div className="flex items-center gap-2.5 min-w-0">
            <Crown className="w-4 h-4 text-crimson-500 shrink-0" />
            <span className="font-display font-bold text-sm truncate">
              Panel MG • {roomCode || 'Pokój'}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-noir-panel border border-noir-border text-emerald-300 shrink-0">
              {onlineCount}/{gameState.players.length} online
            </span>
            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-noir-panel border border-noir-border text-xs shrink-0">
              <button
                type="button"
                onClick={() => onChangeRound(-1)}
                className="p-0.5 hover:text-crimson-glow cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="font-display font-bold px-1">Dzień {gameState.round}</span>
              <button
                type="button"
                onClick={() => onChangeRound(1)}
                className="p-0.5 hover:text-crimson-glow cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-xs shrink-0">
            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-noir-panel border border-noir-border hover:border-crimson-500 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">QR</span>
            </button>
            <button
              type="button"
              onClick={onOpenSetup}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-noir-panel border border-noir-border hover:border-crimson-500 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Konfiguracja</span>
            </button>
            <button
              type="button"
              onClick={() => setShowEndGameModal(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600/25 border border-amber-400/80 hover:bg-amber-600/40 text-amber-100 font-semibold cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Zakończ grę</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Zresetować całą rozgrywkę i wyczyścić karty/statusy?')) {
                  resetAllVotes()
                  setResolvedPlayedIds([])
                  onResetGame()
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-noir-panel border border-noir-border hover:border-red-500 text-red-200 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Reset</span>
            </button>
          </div>
        </div>

        <div className="border-t border-noir-border/60 pt-1.5 flex items-center gap-1.5 h-9 overflow-x-auto whitespace-nowrap text-xs">
          {PHASE_LABELS.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => setActivePhaseHint(idx)}
              className={`px-2.5 py-1 rounded-lg border cursor-pointer shrink-0 transition ${
                activePhaseHint === idx
                  ? 'bg-crimson-600/35 border-crimson-500 text-parchment font-semibold'
                  : 'bg-noir-panel border-noir-border text-muted-rose hover:text-parchment'
              }`}
            >
              {label}
            </button>
          ))}

          <div className="ml-auto flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowPlayedModal(true)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold cursor-pointer ${
                totalPlayedPending > 0
                  ? 'bg-crimson-600/35 border-crimson-500 text-parchment hover:bg-crimson-600/50'
                  : 'bg-noir-panel border-noir-border text-muted-rose hover:text-parchment'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Zagrane ({totalPlayedPending})
            </button>
            <button
              type="button"
              onClick={() => setShowVotePanel((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold cursor-pointer ${
                showVotePanel
                  ? 'bg-amber-600/30 border-amber-400 text-amber-200'
                  : 'bg-noir-panel border-noir-border text-parchment hover:border-amber-400/70'
              }`}
            >
              <Scale className="w-3.5 h-3.5 text-amber-300" />
              Głosy ({voteStats.total})
            </button>
            <button
              type="button"
              onClick={() => setShowCriteriaModal(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-noir-panel border border-crimson-600/70 hover:bg-crimson-700/30 text-parchment font-semibold cursor-pointer"
            >
              <Dices className="w-3.5 h-3.5 text-crimson-glow" />
              Losuj wg kryteriów
            </button>
            <button
              type="button"
              onClick={() => {
                setMoveMode((prev) => !prev)
                setSourceSeat(null)
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border cursor-pointer ${
                moveMode
                  ? 'bg-amber-600/30 border-amber-400 text-amber-200 font-semibold'
                  : 'bg-noir-panel border-noir-border text-muted-rose hover:text-parchment'
              }`}
            >
              <Move className="w-3.5 h-3.5" />
              Przenieś
            </button>
          </div>
        </div>
      </header>

      {cardsCatalog.length === 0 && (
        <div className="rounded-xl border border-amber-500/60 bg-amber-950/35 px-3 py-2 text-xs text-amber-100 flex items-center gap-2 shrink-0">
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
          <span>
            Brak kart w <code>public/cards/cards.json</code> — dodaj je w Trybie Deweloperskim,
            aby rozdawać karty z talii. Role, stół, losowanie graczy i wiadomości już działają.
          </span>
        </div>
      )}

      {/* Główny układ 3-kolumnowy */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)_350px] gap-2.5 min-h-0">
        {/* LEWY PANEL: Talie, odrzucone, na bok */}
        <aside className="bg-noir-surface border border-noir-border rounded-2xl p-3 flex flex-col gap-3 lg:max-h-[calc(100vh-118px)] overflow-hidden">
          <div className="grid grid-cols-3 gap-1 text-[11px]">
            {(
              [
                ['deck', 'Talie'],
                ['discard', 'Odrzucone'],
                ['aside', `Na bok (${gameState.aside.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setLeftTab(key)}
                className={`py-1.5 rounded-lg border font-semibold cursor-pointer ${
                  leftTab === key
                    ? 'bg-crimson-600 border-crimson-500 text-white'
                    : 'bg-noir-panel border-noir-border text-muted-rose hover:text-parchment'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {leftTab === 'deck' &&
              DECK_CATEGORIES.map((cat) => {
                const meta = CARD_CATEGORIES[cat]
                const pile = gameState.deck[cat]
                const isOpen = expandedCat === cat
                return (
                  <div
                    key={cat}
                    className="bg-noir-panel border border-noir-border rounded-xl p-2.5 space-y-2"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedCat(isOpen ? null : cat)}
                      className="w-full flex items-center justify-between text-xs cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                        {meta.label}
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold text-parchment">
                        <Layers className="w-3 h-3 text-muted-rose" />
                        {pile.length}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="pt-1.5 border-t border-noir-border/60 max-h-36 overflow-y-auto space-y-1 text-[11px] text-muted-rose">
                        {pile.length === 0 ? (
                          <div>Pusty stos.</div>
                        ) : (
                          pile.map((inst, idx) => (
                            <div key={inst.instanceId} className="truncate">
                              {idx + 1}. {cardMap.get(inst.cardId)?.name ?? inst.cardId}
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )
              })}

            {leftTab === 'discard' &&
              DECK_CATEGORIES.map((cat) => {
                const meta = CARD_CATEGORIES[cat]
                const pile = gameState.discard[cat]
                const isOpen = expandedCat === cat
                return (
                  <div
                    key={cat}
                    className="bg-noir-panel border border-noir-border rounded-xl p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setExpandedCat(isOpen ? null : cat)}
                        className="inline-flex items-center gap-1.5 font-semibold cursor-pointer"
                      >
                        <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                        {meta.shortLabel}: {pile.length}
                      </button>
                      <button
                        type="button"
                        disabled={pile.length === 0}
                        onClick={() => onShuffleDiscardIntoDeck(cat)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-noir-surface border border-noir-border hover:border-crimson-500 disabled:opacity-40 text-[10px] cursor-pointer"
                      >
                        <Shuffle className="w-3 h-3" />
                        Wtasuj
                      </button>
                    </div>

                    {isOpen && (
                      <div className="pt-1.5 border-t border-noir-border/60 max-h-36 overflow-y-auto space-y-1 text-[11px] text-muted-rose">
                        {pile.length === 0 ? (
                          <div>Brak odrzuconych kart.</div>
                        ) : (
                          pile.map((inst, idx) => (
                            <div key={inst.instanceId} className="truncate">
                              {idx + 1}. {cardMap.get(inst.cardId)?.name ?? inst.cardId}
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )
              })}

            {leftTab === 'aside' && (
              <div className="space-y-2">
                <p className="text-[11px] text-muted-rose">
                  Karty neutralne wracające do graczy oraz karty jednorazowe.
                </p>
                {gameState.aside.length === 0 ? (
                  <div className="text-xs text-muted-rose/75 text-center py-6 bg-noir-panel/50 rounded-xl border border-dashed border-noir-border">
                    Strefa „Na bok” jest pusta.
                  </div>
                ) : (
                  gameState.aside.map((inst) => {
                    const card = cardMap.get(inst.cardId)
                    const meta = card ? CARD_CATEGORIES[card.category] : CARD_CATEGORIES.common
                    const targetId = asideTargetPlayerId || selectedPlayer?.id || sortedPlayers[0]?.id || ''
                    return (
                      <div
                        key={inst.instanceId}
                        className="bg-noir-panel border border-amber-600/50 rounded-xl p-2.5 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold truncate inline-flex items-center gap-1.5">
                            <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                            {card?.name ?? inst.cardId}
                          </span>
                          {card?.isOneTime && (
                            <span className="text-[10px] text-amber-200">1×</span>
                          )}
                        </div>
                        <div className="flex gap-1">
                          <select
                            value={targetId}
                            onChange={(e) => setAsideTargetPlayerId(e.target.value)}
                            className="flex-1 px-1.5 py-1 rounded bg-noir-surface border border-noir-border text-[11px] min-w-0"
                          >
                            {sortedPlayers.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.nickname}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={!targetId}
                            onClick={() => onGiveAsideCardToPlayer(inst.instanceId, targetId)}
                            className="px-2 py-1 rounded bg-emerald-800/80 hover:bg-emerald-700 disabled:opacity-40 text-[10px] text-emerald-50 cursor-pointer shrink-0"
                          >
                            Oddaj
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-1">
                          <button
                            type="button"
                            onClick={() => onReturnAsideCardToDeck(inst.instanceId)}
                            className="py-1 rounded bg-noir-surface border border-noir-border hover:border-crimson-500 text-[10px] cursor-pointer"
                          >
                            Wróć do talii
                          </button>
                          <button
                            type="button"
                            onClick={() => onMoveAsideCardToDiscard(inst.instanceId)}
                            className="py-1 rounded bg-noir-surface border border-noir-border hover:border-red-400 text-[10px] text-red-200 cursor-pointer"
                          >
                            Do odrzuconych
                          </button>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  'Przebudować wszystkie stosy do dobierania z aktualnego cards.json? (Karty na rękach graczy zostaną bez zmian)',
                )
              ) {
                onRebuildDecks()
              }
            }}
            className="w-full py-1.5 rounded-lg bg-noir-panel border border-noir-border hover:border-crimson-500 text-[11px] text-muted-rose hover:text-parchment cursor-pointer"
          >
            Przebuduj talie z bazy kart
          </button>
        </aside>

        {/* ŚRODEK: Rzut stołu z góry */}
        <section className="bg-noir-surface/60 border border-noir-border rounded-2xl p-3 flex flex-col gap-2 min-h-[420px]">
          {patronsMissingWard.length > 0 && (
            <div className="rounded-xl border border-sky-400/70 bg-sky-950/35 px-3 py-2 flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-sky-200">
                <HeartHandshake className="w-4 h-4 shrink-0" />
                Wykryto Patrona bez podopiecznego:
              </span>
              {patronsMissingWard.map((patron) => (
                <button
                  key={patron.id}
                  type="button"
                  onClick={() => {
                    onRandomizePatronTarget(patron.id)
                    setSelectedPlayerId(patron.id)
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600/35 border border-sky-400/80 hover:bg-sky-500/45 text-sky-50 font-semibold text-[11px] cursor-pointer"
                >
                  <Dices className="w-3 h-3" />
                  Wylosuj podopiecznego dla: {patron.nickname}
                </button>
              ))}
            </div>
          )}

          {totalPlayedPending > 0 && (
            <div className="rounded-xl border border-crimson-500/70 bg-crimson-700/20 px-3 py-1.5 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-crimson-glow">
                Zagrane karty do sprawdzenia ({totalPlayedPending}):
              </span>
              {playersWithPlayedCards.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPlayerId(p.id)}
                  className="px-2 py-0.5 rounded-lg bg-noir-panel border border-crimson-500/70 hover:bg-crimson-600/35 text-parchment text-[11px] cursor-pointer"
                >
                  {p.nickname} ({p.playedCards.length})
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowPlayedModal(true)}
                className="ml-auto px-2.5 py-0.5 rounded-lg bg-crimson-600 hover:bg-crimson-500 text-white font-semibold text-[11px] cursor-pointer"
              >
                Otwórz okno Zagrane
              </button>
            </div>
          )}

          <div className="relative flex-1 min-h-0 flex items-center justify-center">
            <DrawGuidePopout
              round={gameState.round}
              players={sortedPlayers}
              cardMap={cardMap}
              selectedPlayerId={selectedPlayerId}
              onSelectPlayer={(pid) => setSelectedPlayerId(pid)}
            />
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
              selectedPlayerId={selectedPlayerId}
              centerTitle={`DZIEŃ ${gameState.round}`}
              centerSubtitle={PHASE_LABELS[activePhaseHint]}
              onSeatClick={(seatIdx, playerId) => {
                if (moveMode) {
                  setSourceSeat((prev) => (prev === seatIdx ? null : seatIdx))
                } else if (playerId) {
                  setSelectedPlayerId(playerId)
                }
              }}
            />
          </div>

          {showVotePanel && (
            <div className="rounded-xl border border-amber-500/50 bg-noir-panel/90 p-3 space-y-2.5 shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Scale className="w-4 h-4 text-amber-300 shrink-0" />
                  <span className="font-display font-bold text-amber-200">
                    Licznik głosów (tylko MG)
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-noir-surface border border-noir-border text-muted-rose">
                    Łącznie: {voteStats.total}
                  </span>
                  {voteStats.leaders.length > 0 && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-950/70 border border-amber-400/70 text-amber-200 font-semibold truncate">
                      {voteStats.leaders.length === 1
                        ? `Prowadzi: ${voteStats.leaders[0].nickname} (${voteStats.max})`
                        : `Remis (${voteStats.max}): ${voteStats.leaders.map((p) => p.nickname).join(', ')}`}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={voteStats.total === 0}
                    onClick={resetAllVotes}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-noir-surface border border-noir-border hover:border-red-400 disabled:opacity-40 text-[11px] text-parchment cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Wyzeruj głosy
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowVotePanel(false)}
                    className="p-1 rounded-lg bg-noir-surface border border-noir-border hover:border-amber-400 text-muted-rose hover:text-parchment cursor-pointer"
                    title="Zwiń licznik"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {sortedPlayers.length === 0 ? (
                <div className="text-xs text-muted-rose text-center py-2">
                  Brak graczy przy stole.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-1.5">
                  {sortedPlayers.map((p) => {
                    const count = votes[p.id] ?? 0
                    const isLeader = voteStats.max > 0 && count === voteStats.max
                    return (
                      <div
                        key={p.id}
                        className={`rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs ${
                          isLeader
                            ? 'bg-amber-950/45 border-amber-400/80'
                            : 'bg-noir-surface border-noir-border'
                        } ${!p.status.alive ? 'opacity-55' : ''}`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedPlayerId(p.id)}
                          className="min-w-0 text-left flex-1 cursor-pointer"
                        >
                          <div className="font-semibold truncate flex items-center gap-1">
                            <span className="truncate">{p.nickname}</span>
                            {p.status.doubleVote && (
                              <span
                                title="Ma status Podwójny głos"
                                className="px-1 py-0.2 rounded bg-amber-950 border border-amber-400/70 text-[9px] text-amber-200 font-bold shrink-0"
                              >
                                2×
                              </span>
                            )}
                            {p.status.muted && (
                              <span title="Wyciszony" className="text-orange-300 shrink-0">
                                <MicOff className="w-3 h-3" />
                              </span>
                            )}
                            {!p.status.alive && (
                              <span title="Wyeliminowany" className="text-red-300 shrink-0">
                                <Skull className="w-3 h-3" />
                              </span>
                            )}
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={count === 0}
                            onClick={() => adjustVotes(p.id, -1)}
                            className="w-6 h-6 rounded bg-noir-panel border border-noir-border hover:border-red-400 disabled:opacity-35 text-[11px] font-bold flex items-center justify-center cursor-pointer"
                            title="Odejmij 1 głos"
                          >
                            -1
                          </button>
                          <span
                            className={`min-w-[24px] text-center font-display font-bold text-sm ${
                              isLeader ? 'text-amber-200' : 'text-parchment'
                            }`}
                          >
                            {count}
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustVotes(p.id, 1)}
                            className="w-6 h-6 rounded bg-noir-panel border border-noir-border hover:border-emerald-400 text-[11px] font-bold flex items-center justify-center cursor-pointer"
                            title="Dodaj 1 głos"
                          >
                            +1
                          </button>
                          <button
                            type="button"
                            onClick={() => adjustVotes(p.id, 2)}
                            className="px-1.5 h-6 rounded bg-amber-950/60 border border-amber-500/60 hover:bg-amber-800/60 text-amber-200 text-[10px] font-bold flex items-center justify-center cursor-pointer"
                            title="Dodaj 2 głosy (np. osoba z podwójnym głosem)"
                          >
                            +2
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {/* PRAWY PANEL: Inspektor wybranego gracza */}
        <aside className="bg-noir-surface border border-noir-border rounded-2xl p-3 flex flex-col gap-3 lg:max-h-[calc(100vh-118px)] overflow-y-auto">
          {!selectedPlayer ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-4 text-xs text-muted-rose">
              Kliknij gracza przy stole, aby podejrzeć jego rolę, karty, zmienić statusy lub
              wysłać mu zieloną kartę.
            </div>
          ) : (
            <>
              {/* Nagłówek gracza + rola */}
              <div className="bg-noir-panel border border-noir-border rounded-xl p-3 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-display font-bold text-base truncate flex items-center gap-1.5">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          selectedPlayer.connected ? 'bg-emerald-400' : 'bg-red-500'
                        }`}
                      />
                      {selectedPlayer.nickname}
                    </div>
                    <div className="text-[11px] text-muted-rose">
                      Miejsce #{selectedPlayer.seatIndex + 1} •{' '}
                      {selectedPlayer.connected ? 'online' : 'rozłączony'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onTogglePlayerStatus(selectedPlayer.id, 'alive')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer shrink-0 ${
                      selectedPlayer.status.alive
                        ? 'bg-red-950/70 border-red-600/80 hover:bg-red-900 text-red-100'
                        : 'bg-emerald-950/70 border-emerald-500/80 hover:bg-emerald-900 text-emerald-100'
                    }`}
                  >
                    {selectedPlayer.status.alive ? (
                      <>
                        <Skull className="w-3.5 h-3.5" />
                        Zabij
                      </>
                    ) : (
                      <>
                        <HeartPulse className="w-3.5 h-3.5" />
                        Wskrześ
                      </>
                    )}
                  </button>
                </div>

                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-muted-rose mb-1">
                    Rola
                  </label>
                  <select
                    value={selectedPlayer.roleId ?? ''}
                    onChange={(e) =>
                      onUpdatePlayerRole(selectedPlayer.id, e.target.value || null)
                    }
                    className={`w-full px-2.5 py-1.5 rounded-lg bg-noir-surface border text-xs font-semibold focus:outline-none ${
                      selectedRole
                        ? `${FACTION_META[selectedRole.faction].borderClass} ${FACTION_META[selectedRole.faction].textClass}`
                        : 'border-noir-border text-muted-rose'
                    }`}
                  >
                    <option value="">(brak roli)</option>
                    {GAME_ROLES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({FACTION_META[r.faction].shortLabel})
                      </option>
                    ))}
                  </select>
                  {selectedRole && (
                    <p className="text-[11px] text-muted-rose mt-1.5 leading-snug">
                      {selectedRole.description}
                    </p>
                  )}
                </div>

                {/* Statusy */}
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  {(
                    [
                      ['muted', 'Wyciszony', MicOff],
                      ['infected', 'Zarażony', Biohazard],
                      ['protectedByPatron', 'Osłona Patrona', Shield],
                      ['hypnotized', 'Zahipnotyzowany', Brain],
                      ['doubleVote', 'Podwójny głos', Scale],
                    ] as const
                  ).map(([key, label, Icon]) => {
                    const active = selectedPlayer.status[key]
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => onTogglePlayerStatus(selectedPlayer.id, key)}
                        className={`inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-left cursor-pointer ${
                          active
                            ? 'bg-crimson-600/30 border-crimson-500 text-parchment font-semibold'
                            : 'bg-noir-surface border-noir-border text-muted-rose hover:text-parchment'
                        }`}
                      >
                        <Icon className="w-3 h-3 shrink-0" />
                        <span className="truncate">{label}</span>
                      </button>
                    )
                  })}
                </div>

                {/* Relacja Patron <-> Podopieczny (ukryta przed podopiecznym) */}
                {patronOfSelectedPlayer && (
                  <div className="rounded-lg border border-sky-400/60 bg-sky-950/35 px-2.5 py-1.5 text-[11px] text-sky-100 flex items-center gap-1.5">
                    <HeartHandshake className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                    <span>
                      Status (ukryty przed graczem): <strong>Podopieczny</strong> — Patron:{' '}
                      <strong>{patronOfSelectedPlayer.nickname}</strong>
                    </span>
                  </div>
                )}

                {selectedPlayer.roleId === 'patron' && (
                  <div className="rounded-lg border border-sky-400/60 bg-sky-950/30 p-2.5 space-y-2 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sky-200 inline-flex items-center gap-1">
                        <HeartHandshake className="w-3.5 h-3.5" />
                        Podopieczny Patrona
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onRandomizePatronTarget(selectedPlayer.id)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-600/40 border border-sky-400/70 hover:bg-sky-500/50 text-sky-50 font-semibold cursor-pointer"
                        >
                          <Dices className="w-3 h-3" />
                          Losuj
                        </button>
                        {selectedPlayer.patronTargetId && (
                          <button
                            type="button"
                            onClick={() => onAssignPatronTarget(selectedPlayer.id, null)}
                            className="px-2 py-0.5 rounded bg-noir-surface border border-noir-border hover:border-red-400 text-muted-rose hover:text-red-200 cursor-pointer"
                          >
                            Wyczyść
                          </button>
                        )}
                      </div>
                    </div>

                    <select
                      value={selectedPlayer.patronTargetId ?? ''}
                      onChange={(e) =>
                        onAssignPatronTarget(selectedPlayer.id, e.target.value || null)
                      }
                      className="w-full px-2 py-1 rounded bg-noir-surface border border-sky-500/60 text-parchment text-xs"
                    >
                      <option value="">(brak podopiecznego)</option>
                      {sortedPlayers
                        .filter((p) => p.id !== selectedPlayer.id)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            #{p.seatIndex + 1} {p.nickname} (
                            {getRoleById(p.roleId)?.name ?? 'brak roli'})
                          </option>
                        ))}
                    </select>

                    {selectedPatronWard && (
                      <div className="space-y-1 pt-1 border-t border-sky-700/40">
                        <div className="text-sky-100">
                          Rola podopiecznego:{' '}
                          <strong>
                            {getRoleById(selectedPatronWard.roleId)?.name ?? 'brak roli'}
                          </strong>
                        </div>
                        <PlayerStatusBadges status={selectedPatronWard.status} compact />
                      </div>
                    )}
                  </div>
                )}

                {/* Głosy na gracza (tylko MG) */}
                <div className="pt-2 border-t border-noir-border/70 flex items-center justify-between gap-2 text-xs">
                  <span className="text-[11px] text-amber-200 font-semibold inline-flex items-center gap-1">
                    <Scale className="w-3.5 h-3.5" />
                    Głosy (tylko MG):
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={(votes[selectedPlayer.id] ?? 0) === 0}
                      onClick={() => adjustVotes(selectedPlayer.id, -1)}
                      className="px-2 py-1 rounded-lg bg-noir-surface border border-noir-border hover:border-red-400 disabled:opacity-35 text-[11px] font-bold cursor-pointer"
                    >
                      -1
                    </button>
                    <span className="min-w-[26px] text-center font-display font-bold text-sm text-amber-200">
                      {votes[selectedPlayer.id] ?? 0}
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustVotes(selectedPlayer.id, 1)}
                      className="px-2 py-1 rounded-lg bg-noir-surface border border-noir-border hover:border-emerald-400 text-[11px] font-bold cursor-pointer"
                    >
                      +1
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustVotes(selectedPlayer.id, 2)}
                      className="px-2 py-1 rounded-lg bg-amber-950/60 border border-amber-500/60 hover:bg-amber-800/60 text-amber-200 text-[11px] font-bold cursor-pointer"
                    >
                      +2
                    </button>
                  </div>
                </div>
              </div>

              {/* Wyślij wiadomość (zielona karta) */}
              <div className="bg-emerald-950/30 border border-emerald-700/60 rounded-xl p-3 space-y-2">
                <div className="text-[11px] font-semibold text-emerald-200 uppercase tracking-wider">
                  Wyślij wiadomość (zielona karta)
                </div>
                <textarea
                  rows={2}
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder="Np. Wynik Aktówki: Impostor..."
                  className="w-full px-2.5 py-1.5 rounded-lg bg-noir-bg/80 border border-emerald-700/60 focus:border-emerald-400 focus:outline-none text-xs resize-y"
                />
                <button
                  type="button"
                  disabled={!msgText.trim()}
                  onClick={handleSendMsgSubmit}
                  className="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-noir-bg font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Wyślij do {selectedPlayer.nickname}
                </button>
                {selectedPlayer.messages.length > 0 && (
                  <div className="max-h-24 overflow-y-auto space-y-1 pt-1 text-[10px]">
                    {selectedPlayer.messages.map((m) => (
                      <div
                        key={m.id}
                        className={`flex items-start justify-between gap-2 border-t border-emerald-800/40 pt-1 ${
                          m.tone === 'red' ? 'text-red-200' : 'text-emerald-100/80'
                        }`}
                      >
                        <span className="truncate inline-flex items-center gap-1.5 min-w-0">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              m.tone === 'red' ? 'bg-red-400' : 'bg-emerald-400'
                            }`}
                          />
                          <span className="truncate">{m.text}</span>
                        </span>
                        <span
                          className={`shrink-0 ${
                            m.read ? 'text-emerald-300' : 'text-amber-300'
                          }`}
                        >
                          {m.read ? 'odczytano' : 'czeka'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Wydawanie kart */}
              <div className="bg-noir-panel border border-noir-border rounded-xl p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-rose">
                    Dobierz / wydaj kartę
                  </span>
                  {selectedPlayer.hand.length >= 3 && (
                    <span className="text-[10px] text-amber-300">
                      Limit ręki (3): {selectedPlayer.hand.length}
                    </span>
                  )}
                </div>

                <div className="flex gap-1.5">
                  <select
                    value={drawCategory}
                    onChange={(e) => setDrawCategory(e.target.value as DeckCategory)}
                    className="flex-1 px-2 py-1.5 rounded-lg bg-noir-surface border border-noir-border text-xs min-w-0"
                  >
                    {DECK_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {CARD_CATEGORIES[cat].shortLabel} ({gameState.deck[cat].length})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={gameState.deck[drawCategory].length === 0}
                    onClick={() => onDrawRandomCardToPlayer(selectedPlayer.id, drawCategory)}
                    className="px-2.5 py-1.5 rounded-lg bg-crimson-600 hover:bg-crimson-500 disabled:opacity-40 text-white font-semibold cursor-pointer shrink-0"
                  >
                    Losowa
                  </button>
                </div>

                {cardsCatalog.length > 0 && (
                  <div className="flex gap-1.5">
                    <select
                      value={specificCardId}
                      onChange={(e) => setSpecificCardId(e.target.value)}
                      className="flex-1 px-2 py-1.5 rounded-lg bg-noir-surface border border-noir-border text-xs min-w-0"
                    >
                      <option value="">Wybierz konkretną...</option>
                      {cardsCatalog.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({CARD_CATEGORIES[c.category].shortLabel})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!specificCardId}
                      onClick={() => {
                        onGiveSpecificCardToPlayer(selectedPlayer.id, specificCardId)
                        setSpecificCardId('')
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-noir-surface border border-noir-border hover:border-crimson-500 disabled:opacity-40 font-semibold cursor-pointer shrink-0"
                    >
                      Daj
                    </button>
                  </div>
                )}
              </div>

              {/* Zagrane karty (użyte przez gracza) */}
              <div className="space-y-2">
                <div className="text-[11px] uppercase tracking-wider font-semibold text-crimson-glow">
                  Użyte / zagrane karty ({selectedPlayer.playedCards.length})
                </div>
                {selectedPlayer.playedCards.length === 0 ? (
                  <div className="text-[11px] text-muted-rose/75 bg-noir-panel/40 border border-dashed border-noir-border rounded-xl p-2.5 text-center">
                    Brak zagranych kart do rozpatrzenia.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {selectedPlayer.playedCards.map((inst) =>
                      renderCardEntry(selectedPlayer, inst, 'played'),
                    )}
                  </div>
                )}
              </div>

              {/* Karty na ręce */}
              <div className="space-y-2">
                <div className="text-[11px] uppercase tracking-wider font-semibold text-muted-rose">
                  Na ręce ({selectedPlayer.hand.length})
                </div>
                {selectedPlayer.hand.length === 0 ? (
                  <div className="text-[11px] text-muted-rose/75 bg-noir-panel/40 border border-dashed border-noir-border rounded-xl p-2.5 text-center">
                    Gracz nie ma kart na ręce.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {selectedPlayer.hand.map((inst) =>
                      renderCardEntry(selectedPlayer, inst, 'hand'),
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </aside>
      </main>

      {showCriteriaModal && (
        <CriteriaDrawModal
          players={gameState.players}
          roles={GAME_ROLES}
          onSendMessageToPlayer={onSendMessage}
          onApplyDrawEffects={onApplyDrawEffects}
          onClose={() => setShowCriteriaModal(false)}
        />
      )}

      {showQrModal && roomCode && (
        <div
          className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowQrModal(false)}
        >
          <div
            className="bg-noir-surface border border-noir-border rounded-2xl p-6 text-center space-y-3 max-w-xs w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-sm">Dołącz do pokoju</span>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="p-1 rounded border border-noir-border hover:border-crimson-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-3xl font-display font-extrabold tracking-[0.25em] text-crimson-glow">
              {roomCode}
            </div>
            <div className="flex justify-center">
              <div className="bg-white p-3 rounded-xl">
                <QRCodeSVG value={buildJoinUrl(roomCode)} size={180} />
              </div>
            </div>
          </div>
        </div>
      )}

      {showPlayedModal && (
        <PlayedCardsModal
          players={sortedPlayers}
          cardMap={cardMap}
          resolvedInstanceIds={resolvedPlayedIds}
          onToggleResolved={toggleResolvedPlayed}
          onSelectPlayer={(pid) => setSelectedPlayerId(pid)}
          onInspectCard={(card, instance) => setInspectCard({ card, instance })}
          onDiscard={handleDiscardPlayed}
          onAside={handleAsidePlayed}
          onReturnToHand={handleReturnPlayedToHand}
          onDiscardAllResolved={handleDiscardAllResolved}
          onClose={() => setShowPlayedModal(false)}
        />
      )}

      {showEndGameModal && (
        <EndGameModal
          players={sortedPlayers}
          initialDayCount={gameState.round}
          onConfirm={(summary) => {
            setShowEndGameModal(false)
            onFinishGame(summary)
          }}
          onClose={() => setShowEndGameModal(false)}
        />
      )}

      {inspectCard && (
        <CardViewer
          card={inspectCard.card}
          initialValues={inspectCard.instance.values}
          editable={false}
          submitted={inspectCard.instance.submitted}
          onClose={() => setInspectCard(null)}
        />
      )}
    </div>
  )
}