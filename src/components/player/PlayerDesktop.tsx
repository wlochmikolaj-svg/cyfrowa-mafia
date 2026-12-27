import { useMemo, useState } from 'react'
import {
  Eye,
  EyeOff,
  HeartHandshake,
  LogOut,
  Mail,
  RefreshCw,
  Shield,
  Wifi,
  WifiOff,
} from 'lucide-react'
import type { CardDefinition, CardInstance, PlayerSnapshot } from '../../types/game'
import PlayerStatusBadges from './PlayerStatusBadges'
import { CARD_CATEGORIES } from '../../data/cardCategories'
import { FACTION_META } from '../table/tableUtils'
import GameTable from '../table/GameTable'
import type { PlayerNetStatus } from '../../network/peerService'

interface PlayerDesktopProps {
  snapshot: PlayerSnapshot
  netStatus: PlayerNetStatus
  onReconnect: () => void
  onLeave: () => void
  onOpenCard: (inst: CardInstance, card: CardDefinition, editable: boolean) => void
  onOpenMessage: (messageId: string) => void
}

export default function PlayerDesktop({
  snapshot,
  netStatus,
  onReconnect,
  onLeave,
  onOpenCard,
  onOpenMessage,
}: PlayerDesktopProps) {
  const [revealRole, setRevealRole] = useState(false)
  const [cardTab, setCardTab] = useState<'hand' | 'played'>('hand')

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
    <div className="h-screen overflow-hidden bg-noir-bg text-parchment flex flex-col">
      {/* Górny pasek */}
      <header className="h-14 shrink-0 bg-noir-surface border-b border-noir-border px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="font-display font-bold text-base tracking-wide text-crimson-500 shrink-0">
            CYFROWA MAFIA
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-noir-panel border border-noir-border text-xs font-semibold shrink-0">
            Dzień {snapshot.round}
          </span>

          {/* Odsłanianie własnej roli */}
          <button
            type="button"
            onClick={() => setRevealRole((prev) => !prev)}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs cursor-pointer ${
              revealRole && roleMeta
                ? `bg-noir-panel ${roleMeta.borderClass} ${roleMeta.textClass} font-bold`
                : 'bg-noir-panel border-noir-border text-parchment'
            }`}
          >
            {revealRole ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>
              Rola:{' '}
              {revealRole
                ? snapshot.myRole?.name ?? 'Brak'
                : '••••••••'}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs shrink-0">
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border ${
              netStatus === 'connected'
                ? 'border-emerald-600/70 bg-emerald-950/60 text-emerald-200'
                : 'border-red-500/70 bg-red-950/60 text-red-200'
            }`}
          >
            {netStatus === 'connected' ? (
              <Wifi className="w-3.5 h-3.5" />
            ) : (
              <WifiOff className="w-3.5 h-3.5" />
            )}
            <span>{netStatus === 'connected' ? 'Połączono' : 'Rozłączono'}</span>
          </div>

          {netStatus !== 'connected' && (
            <button
              type="button"
              onClick={onReconnect}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600/30 border border-amber-400 text-amber-200 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Wznów
            </button>
          )}

          <button
            type="button"
            onClick={onLeave}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-noir-panel border border-noir-border hover:border-red-500 text-muted-rose hover:text-red-200 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Wyjdź
          </button>
        </div>
      </header>

      {/* Pasek aktualnych statusów gracza */}
      <div className="shrink-0 bg-noir-panel/70 border-b border-noir-border px-4 py-1.5 flex flex-wrap items-center gap-2">
        <span className="text-[11px] uppercase tracking-wider text-muted-rose font-semibold shrink-0">
          Twoje statusy:
        </span>
        <PlayerStatusBadges status={snapshot.myStatus} />
      </div>

      {/* Główny układ: lewo (stół + dolne menu kart), prawo (czat wiadomości MG) */}
      <div className="flex-1 grid grid-cols-[minmax(0,1fr)_310px] min-h-0">
        <div className="flex flex-col min-h-0 min-w-0">
          {/* Ciągle otwarty widok stołu */}
          <main className="flex-1 overflow-auto p-4 flex flex-col items-center justify-center">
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
              centerTitle={`DZIEŃ ${snapshot.round}`}
              centerSubtitle={
                revealRole && snapshot.myRole
                  ? snapshot.myRole.name
                  : snapshot.phase === 'setup'
                    ? 'Oczekiwanie na start'
                    : 'Widok stołu'
              }
            />
            {revealRole && snapshot.myRole?.description && (
              <p className="mt-3 max-w-xl text-center text-xs text-muted-rose bg-noir-surface/80 border border-noir-border rounded-xl px-3.5 py-2">
                {snapshot.myRole.description}
              </p>
            )}
            {revealRole && snapshot.myRole?.id === 'patron' && (
              <div className="mt-2 max-w-xl w-full rounded-xl border border-sky-400/60 bg-sky-950/35 px-3.5 py-2 text-xs text-sky-100 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                {snapshot.knownPatronWard ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <HeartHandshake className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                      Podopieczny:{' '}
                      <strong className="text-white">
                        #{snapshot.knownPatronWard.seatIndex + 1} {snapshot.knownPatronWard.nickname}
                      </strong>
                      {snapshot.knownPatronWard.roleName && (
                        <span className="text-sky-200">
                          ({snapshot.knownPatronWard.roleName})
                        </span>
                      )}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-semibold ${
                        snapshot.knownPatronWard.protectedByPatron
                          ? 'bg-sky-600/35 border-sky-300 text-sky-50'
                          : 'bg-noir-panel/80 border-noir-border text-muted-rose'
                      }`}
                    >
                      <Shield className="w-3 h-3 shrink-0" />
                      {snapshot.knownPatronWard.protectedByPatron
                        ? 'Osłona Patrona aktywna'
                        : 'Brak osłony Patrona'}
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
          </main>

          {/* Dolny pasek kart */}
          <section className="h-[198px] shrink-0 bg-noir-surface border-t border-noir-border px-4 py-2.5 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-xs shrink-0">
              <button
                type="button"
                onClick={() => setCardTab('hand')}
                className={`px-3 py-1 rounded-lg border font-semibold cursor-pointer ${
                  cardTab === 'hand'
                    ? 'bg-crimson-600 border-crimson-500 text-white'
                    : 'bg-noir-panel border-noir-border text-muted-rose hover:text-parchment'
                }`}
              >
                Karty na ręce ({snapshot.myHand.length})
              </button>
              <button
                type="button"
                onClick={() => setCardTab('played')}
                className={`px-3 py-1 rounded-lg border font-semibold cursor-pointer ${
                  cardTab === 'played'
                    ? 'bg-crimson-600 border-crimson-500 text-white'
                    : 'bg-noir-panel border-noir-border text-muted-rose hover:text-parchment'
                }`}
              >
                Zagrane ({snapshot.myPlayedCards.length})
              </button>
              <span className="ml-auto text-[11px] text-muted-rose">
                Kliknij kartę, aby ją powiększyć i wypełnić.
              </span>
            </div>

            <div className="flex-1 flex items-center gap-3 overflow-x-auto pb-1">
              {cardsToShow.length === 0 ? (
                <div className="text-xs text-muted-rose/80 px-2">
                  {cardTab === 'hand'
                    ? 'Brak kart na ręce.'
                    : 'Nie zagrałeś jeszcze żadnej karty.'}
                </div>
              ) : (
                cardsToShow.map((inst) => {
                  const card = cardMap.get(inst.cardId)
                  if (!card) return null
                  const meta = CARD_CATEGORIES[card.category]
                  return (
                    <button
                      key={inst.instanceId}
                      type="button"
                      onClick={() => onOpenCard(inst, card, cardTab === 'hand')}
                      className="h-full aspect-[63/88] shrink-0 rounded-xl border border-noir-border hover:border-crimson-500 hover:-translate-y-1 transition bg-noir-panel overflow-hidden relative shadow-lg cursor-pointer flex flex-col justify-between text-left"
                    >
                      {card.imageUrl ? (
                        <img
                          src={card.imageUrl}
                          alt={card.name}
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                      ) : (
                        <div className="p-2 text-[11px] font-display font-bold text-center my-auto">
                          {card.name}
                        </div>
                      )}
                      <div className="relative mt-auto bg-gradient-to-t from-black/90 via-black/65 to-transparent p-1.5 pt-4">
                        <div className="text-[10px] font-semibold truncate text-white">
                          {card.name}
                        </div>
                        <div className="flex items-center justify-between text-[9px] text-white/80">
                          <span>{meta.shortLabel}</span>
                          {card.power !== undefined && <span>Siła {card.power}</span>}
                        </div>
                      </div>
                      {card.isSecret && (
                        <span className="absolute top-1 right-1 text-xs drop-shadow">🤫</span>
                      )}
                    </button>
                  )
                })
              )}
            </div>
          </section>
        </div>

        {/* Prawa strona: stały czat wiadomości od MG */}
        <aside className="bg-noir-surface border-l border-noir-border flex flex-col min-h-0">
          <div className="px-3.5 py-3 border-b border-noir-border flex items-center justify-between">
            <span className="inline-flex items-center gap-2 font-display font-bold text-sm text-emerald-200">
              <Mail className="w-4 h-4" />
              Wiadomości od MG
            </span>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-noir-bg text-[10px] font-extrabold">
                {unreadCount} nowe
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {snapshot.myMessages.length === 0 ? (
              <div className="text-xs text-muted-rose/75 text-center py-8 px-2">
                Tutaj pojawią się wszystkie tajne wiadomości wysłane przez Mistrza Gry.
              </div>
            ) : (
              snapshot.myMessages
                .slice()
                .reverse()
                .map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onOpenMessage(m.id)}
                    className={`w-full text-left rounded-xl border p-3 text-xs space-y-1 transition cursor-pointer ${
                      m.tone === 'red'
                        ? m.read
                          ? 'bg-red-950/25 border-red-800/70 hover:border-red-500 text-red-100'
                          : 'bg-red-950/70 border-red-400 text-white shadow'
                        : m.read
                          ? 'bg-noir-panel border-noir-border hover:border-emerald-700 text-parchment'
                          : 'bg-emerald-950/60 border-emerald-400 text-white shadow'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] opacity-75">
                      <span>{m.read ? 'Odczytano' : 'Nieodczytane'}</span>
                      <span className="font-mono">
                        {new Date(m.timestamp).toLocaleTimeString('pl-PL', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap break-words leading-relaxed">{m.text}</p>
                  </button>
                ))
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}