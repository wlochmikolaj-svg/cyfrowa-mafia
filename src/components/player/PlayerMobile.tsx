import { useMemo, useState } from 'react'
import {
  Eye,
  EyeOff,
  HeartHandshake,
  Layers,
  LogOut,
  Mail,
  RefreshCw,
  Shield,
  Table2,
  X,
} from 'lucide-react'
import type { CardDefinition, CardInstance, PlayerSnapshot } from '../../types/game'
import PlayerStatusBadges from './PlayerStatusBadges'
import { CARD_CATEGORIES } from '../../data/cardCategories'
import { FACTION_META } from '../table/tableUtils'
import GameTable from '../table/GameTable'
import type { PlayerNetStatus } from '../../network/peerService'

interface PlayerMobileProps {
  snapshot: PlayerSnapshot
  netStatus: PlayerNetStatus
  onReconnect: () => void
  onLeave: () => void
  onOpenCard: (inst: CardInstance, card: CardDefinition, editable: boolean) => void
  onOpenMessage: (messageId: string) => void
}

export default function PlayerMobile({
  snapshot,
  netStatus,
  onReconnect,
  onLeave,
  onOpenCard,
  onOpenMessage,
}: PlayerMobileProps) {
  const [revealRole, setRevealRole] = useState(false)
  const [cardTab, setCardTab] = useState<'hand' | 'played'>('hand')
  const [showTableModal, setShowTableModal] = useState(false)
  const [showInboxModal, setShowInboxModal] = useState(false)

  const cardMap = useMemo(() => {
    const map = new Map<string, CardDefinition>()
    for (const c of snapshot.cardCatalog) map.set(c.id, c)
    return map
  }, [snapshot.cardCatalog])

  const unreadCount = useMemo(
    () => snapshot.myMessages.filter((m) => !m.read).length,
    [snapshot.myMessages],
  )

  const cardsToShow = cardTab === 'hand' ? snapshot.myHand : snapshot.myPlayedCards
  const roleMeta = snapshot.myRole ? FACTION_META[snapshot.myRole.faction] : null

  return (
    <div className="min-h-dvh overflow-x-hidden bg-noir-bg text-parchment flex flex-col">
      {/* Górny pasek */}
      <header className="bg-noir-surface border-b border-noir-border px-3 py-2.5 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="font-display font-bold text-sm truncate">
            Dzień {snapshot.round}
          </div>
          <div className="text-[11px] text-muted-rose">
            {netStatus === 'connected' ? 'Połączono P2P' : 'Rozłączono'}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowTableModal(true)}
            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-noir-panel border border-noir-border hover:border-crimson-500 text-xs font-semibold cursor-pointer"
          >
            <Table2 className="w-4 h-4 text-crimson-glow" />
            Stół
          </button>

          <button
            type="button"
            onClick={() => setShowInboxModal(true)}
            className="relative p-2 rounded-xl bg-noir-panel border border-noir-border hover:border-emerald-500 cursor-pointer"
            title="Wiadomości od MG"
          >
            <Mail className="w-4 h-4 text-emerald-300" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] rounded-full bg-emerald-500 text-noir-bg text-[10px] font-extrabold flex items-center justify-center px-1">
                {unreadCount}
              </span>
            )}
          </button>

          {netStatus !== 'connected' ? (
            <button
              type="button"
              onClick={onReconnect}
              className="p-2 rounded-xl bg-amber-600/30 border border-amber-400 text-amber-200 cursor-pointer"
              title="Połącz ponownie"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onLeave}
              className="p-2 rounded-xl bg-noir-panel border border-noir-border text-muted-rose cursor-pointer"
              title="Opuść pokój"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Karta mojej roli (domyślnie zasłonięta) */}
      <div className="px-3 pt-3 shrink-0">
        <button
          type="button"
          onClick={() => setRevealRole((prev) => !prev)}
          className={`w-full rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition cursor-pointer ${
            revealRole && roleMeta
              ? `bg-noir-panel ${roleMeta.borderClass}`
              : 'bg-noir-surface border-noir-border'
          }`}
        >
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-wider text-muted-rose">
              Moja rola (stuknij, aby {revealRole ? 'ukryć' : 'pokazać'})
            </div>
            <div
              className={`font-display font-bold text-base truncate ${
                revealRole && roleMeta ? roleMeta.textClass : 'text-parchment'
              }`}
            >
              {revealRole
                ? snapshot.myRole?.name ?? 'Jeszcze nie przydzielono'
                : '••••••••••••'}
            </div>
          </div>
          {revealRole ? (
            <EyeOff className="w-4 h-4 text-muted-rose shrink-0" />
          ) : (
            <Eye className="w-4 h-4 text-crimson-glow shrink-0" />
          )}
        </button>

        {revealRole && snapshot.myRole?.description && (
          <p className="mt-1.5 px-1 text-[11px] text-muted-rose leading-snug">
            {snapshot.myRole.description}
          </p>
        )}
        {revealRole && snapshot.myRole?.id === 'patron' && (
          <div className="mt-2 rounded-xl border border-sky-400/60 bg-sky-950/35 px-3 py-2 text-[11px] text-sky-100 flex flex-wrap items-center justify-between gap-1.5">
            {snapshot.knownPatronWard ? (
              <>
                <span className="inline-flex items-center gap-1.5 font-semibold min-w-0">
                  <HeartHandshake className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                  <span className="truncate">
                    Podopieczny: <strong className="text-white">{snapshot.knownPatronWard.nickname}</strong>
                    {snapshot.knownPatronWard.roleName ? ` (${snapshot.knownPatronWard.roleName})` : ''}
                  </span>
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-semibold shrink-0 ${
                    snapshot.knownPatronWard.protectedByPatron
                      ? 'bg-sky-600/35 border-sky-300 text-sky-50'
                      : 'bg-noir-panel/80 border-noir-border text-muted-rose'
                  }`}
                >
                  <Shield className="w-3 h-3 shrink-0" />
                  {snapshot.knownPatronWard.protectedByPatron ? 'Osłona aktywna' : 'Brak osłony'}
                </span>
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-sky-200/85">
                <HeartHandshake className="w-3.5 h-3.5 shrink-0" />
                Podopieczny nie został jeszcze przypisany przez MG.
              </span>
            )}
          </div>
        )}
      </div>

      {/* Aktualne statusy gracza */}
      <div className="px-3 pt-2.5 shrink-0">
        <div className="rounded-xl border border-noir-border bg-noir-surface/80 px-3 py-2 flex flex-col gap-1.5">
          <div className="text-[10px] uppercase tracking-wider text-muted-rose font-semibold">
            Twoje aktualne statusy
          </div>
          <PlayerStatusBadges status={snapshot.myStatus} compact />
        </div>
      </div>

      {/* Zakładka: Na ręce / Zagrane */}
      <div className="px-3 pt-3 flex items-center gap-2 text-xs shrink-0">
        <button
          type="button"
          onClick={() => setCardTab('hand')}
          className={`flex-1 py-2 rounded-xl border font-semibold cursor-pointer ${
            cardTab === 'hand'
              ? 'bg-crimson-600 border-crimson-500 text-white'
              : 'bg-noir-panel border-noir-border text-muted-rose'
          }`}
        >
          Na ręce ({snapshot.myHand.length})
        </button>
        <button
          type="button"
          onClick={() => setCardTab('played')}
          className={`flex-1 py-2 rounded-xl border font-semibold cursor-pointer ${
            cardTab === 'played'
              ? 'bg-crimson-600 border-crimson-500 text-white'
              : 'bg-noir-panel border-noir-border text-muted-rose'
          }`}
        >
          Zagrane ({snapshot.myPlayedCards.length})
        </button>
      </div>

      {/* Pozioma karuzela kart */}
      <main className="flex-1 flex flex-col justify-center py-4 min-h-0">
        {cardsToShow.length === 0 ? (
          <div className="mx-3 rounded-2xl border border-dashed border-noir-border bg-noir-surface/60 p-8 text-center text-sm text-muted-rose">
            <Layers className="w-8 h-8 mx-auto mb-2 opacity-60" />
            {cardTab === 'hand'
              ? snapshot.phase === 'setup'
                ? 'Oczekiwanie na rozpoczęcie gry przez Mistrza Gry.'
                : 'Nie masz aktualnie żadnych kart na ręce.'
              : 'Nie zagrałeś jeszcze żadnych kart.'}
          </div>
        ) : (
          <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory px-6 pb-2 items-center">
            {cardsToShow.map((inst) => {
              const card = cardMap.get(inst.cardId)
              if (!card) return null
              const meta = CARD_CATEGORIES[card.category]
              return (
                <button
                  key={inst.instanceId}
                  type="button"
                  onClick={() => onOpenCard(inst, card, cardTab === 'hand')}
                  className="snap-center shrink-0 w-[74vw] max-w-[280px] rounded-2xl border-2 border-noir-border hover:border-crimson-500 bg-noir-panel overflow-hidden shadow-2xl flex flex-col text-left cursor-pointer"
                >
                  <div className="aspect-[63/88] w-full bg-noir-bg relative overflow-hidden flex items-center justify-center">
                    {card.imageUrl ? (
                      <img
                        src={card.imageUrl}
                        alt={card.name}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div className="p-4 text-center space-y-2">
                        <div className="font-display font-bold text-lg text-parchment">
                          {card.name}
                        </div>
                        {card.description && (
                          <div className="text-xs text-muted-rose line-clamp-4">
                            {card.description}
                          </div>
                        )}
                      </div>
                    )}
                    {card.power !== undefined && (
                      <span className="absolute bottom-2 left-2 w-7 h-7 rounded-full bg-black/80 border border-crimson-500 text-xs font-bold flex items-center justify-center">
                        {card.power}
                      </span>
                    )}
                    {card.isSecret && (
                      <span className="absolute top-2 right-2 text-lg drop-shadow">🤫</span>
                    )}
                  </div>
                  <div className="p-3 flex items-center justify-between gap-2 bg-noir-surface">
                    <span className="font-display font-bold text-sm truncate">
                      {card.name}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] border shrink-0 ${meta.badgeClass}`}
                    >
                      {meta.shortLabel}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </main>

      {/* Modal: Stół z auto-rotacją */}
      {showTableModal && (
        <div
          className="fixed inset-0 z-40 bg-black/85 backdrop-blur-sm flex items-center justify-center p-2"
          onClick={() => setShowTableModal(false)}
        >
          <div
            className="w-full max-w-md max-h-[92dvh] bg-noir-surface border border-noir-border rounded-2xl p-3 flex flex-col gap-3 overflow-y-auto overscroll-contain"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-sm">Rzut stołu</span>
              <button
                type="button"
                onClick={() => setShowTableModal(false)}
                className="p-1.5 rounded-lg border border-noir-border hover:border-crimson-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <GameTable
              tableType={snapshot.tableType}
              seatCount={snapshot.seatCount}
              viewMode="player"
              mgAtTable={snapshot.mgAtTable}
              rectEndSeats={snapshot.rectEndSeats}
              rectSideCounts={snapshot.rectSideCounts}
              publicPlayers={snapshot.players}
              viewerSeatIndex={snapshot.mySeatIndex}
              knownImpostorIds={snapshot.knownImpostorIds}
              knownInfectedIds={snapshot.knownInfectedIds}
              knownPatronWardId={snapshot.knownPatronWard?.id ?? null}
              knownPatronWardProtected={snapshot.knownPatronWard?.protectedByPatron ?? false}
              compact
              centerTitle={`DZIEŃ ${snapshot.round}`}
              centerSubtitle="Widok stołu"
            />
            {snapshot.knownImpostorIds.length > 0 && (
              <p className="text-[11px] text-center text-red-300">
                Czerwonym znacznikiem <strong>IMP</strong> oznaczono pozostałych Impostorów.
              </p>
            )}
            {snapshot.knownInfectedIds.length > 0 && (
              <p className="text-[11px] text-center text-lime-300">
                Limonkową ramką i ikoną skażenia oznaczono zarażonych przez Ciebie graczy.
              </p>
            )}
            {snapshot.knownPatronWard && (
              <p className="text-[11px] text-center text-sky-300">
                Błękitną ramką i znacznikiem <strong>POD</strong> oznaczono Twojego podopiecznego
                {snapshot.knownPatronWard.protectedByPatron ? ' (osłona Patrona aktywna).' : '.'}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Modal: Historia wiadomości od MG */}
      {showInboxModal && (
        <div
          className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3"
          onClick={() => setShowInboxModal(false)}
        >
          <div
            className="w-full max-w-md max-h-[85vh] bg-noir-surface border border-noir-border rounded-2xl p-4 flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-sm text-emerald-200">
                Wiadomości od MG ({snapshot.myMessages.length})
              </span>
              <button
                type="button"
                onClick={() => setShowInboxModal(false)}
                className="p-1.5 rounded-lg border border-noir-border hover:border-crimson-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain space-y-2">
              {snapshot.myMessages.length === 0 ? (
                <div className="text-xs text-muted-rose text-center py-8">
                  Nie masz jeszcze żadnych wiadomości od Mistrza Gry.
                </div>
              ) : (
                snapshot.myMessages.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setShowInboxModal(false)
                      onOpenMessage(m.id)
                    }}
                    className={`w-full text-left rounded-xl border p-3 text-xs space-y-1 cursor-pointer ${
                      m.tone === 'red'
                        ? m.read
                          ? 'bg-red-950/25 border-red-800/70 text-red-100'
                          : 'bg-red-950/70 border-red-400 text-white shadow'
                        : m.read
                          ? 'bg-noir-panel border-noir-border text-parchment/90'
                          : 'bg-emerald-950/50 border-emerald-500 text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] opacity-75">
                      <span>{m.read ? 'Odczytano' : 'Nowa wiadomość'}</span>
                      <span>
                        {new Date(m.timestamp).toLocaleTimeString('pl-PL', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap break-words">{m.text}</p>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}