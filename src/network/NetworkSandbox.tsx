import { useEffect, useMemo, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  Link2,
  Loader2,
  LogOut,
  RefreshCw,
  Send,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react'
import type {
  CardDefinition,
  CardsDatabase,
  DeviceType,
  GameState,
  MgMessage,
  PileMap,
  Player,
  PlayerSnapshot,
  PlayerStatus,
} from '../types/game'
import { GAME_ROLES } from '../data/roles'
import GameTable from '../components/table/GameTable'
import {
  HostPeerManager,
  PlayerPeerManager,
  buildJoinUrl,
  buildPlayerSnapshot,
  getOrCreatePlayerToken,
  getRoomFromUrl,
  getSavedNickname,
  normalizeRoomCode,
  saveNickname,
  type HostNetStatus,
  type PlayerNetStatus,
} from './peerService'

interface NetworkSandboxProps {
  initialMode: 'host' | 'player'
  device: DeviceType
  onBack: () => void
}

function createDefaultStatus(): PlayerStatus {
  return {
    alive: true,
    muted: false,
    infected: false,
    protectedByPatron: false,
    hypnotized: false,
    doubleVote: false,
  }
}

function createEmptyPiles(): PileMap {
  return {
    impostor: [],
    crewmate: [],
    neutral: [],
    common: [],
    green: [],
    red: [],
  }
}

export default function NetworkSandbox({
  initialMode,
  device,
  onBack,
}: NetworkSandboxProps) {
  const [cardsCatalog, setCardsCatalog] = useState<CardDefinition[]>([])
  const [greenCardBgUrl, setGreenCardBgUrl] = useState('')

  // Wspólne logi testowe
  const [logs, setLogs] = useState<string[]>([])
  const pushLog = (text: string) => {
    const time = new Date().toLocaleTimeString('pl-PL', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
    setLogs((prev) => [`[${time}] ${text}`, ...prev].slice(0, 12))
  }

  // Wczytanie bazy kart (opcjonalnie, głównie po tło zielonej karty)
  useEffect(() => {
    let cancelled = false
    fetch(`/cards/cards.json?t=${Date.now()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Partial<CardsDatabase> | null) => {
        if (cancelled || !data) return
        setGreenCardBgUrl(typeof data.greenCardBgUrl === 'string' ? data.greenCardBgUrl : '')
        setCardsCatalog(Array.isArray(data.cards) ? data.cards : [])
      })
      .catch(() => {
        // brak zapisanej bazy kart — nadal można testować sieć
      })
    return () => {
      cancelled = true
    }
  }, [])

  // ===== STAN HOSTA =====
  const hostManagerRef = useRef<HostPeerManager | null>(null)
  const [hostStatus, setHostStatus] = useState<HostNetStatus>('idle')
  const [hostInfo, setHostInfo] = useState('Kliknij „Utwórz pokój”, aby uruchomić hosta P2P.')
  const [roomCode, setRoomCode] = useState('')
  const [copiedKey, setCopiedKey] = useState<'code' | 'link' | null>(null)
  const [players, setPlayers] = useState<Player[]>([])

  // ===== STAN GRACZA =====
  const playerManagerRef = useRef<PlayerPeerManager | null>(null)
  const playerToken = useMemo(() => getOrCreatePlayerToken(), [])
  const [playerStatus, setPlayerStatus] = useState<PlayerNetStatus>('idle')
  const [playerInfo, setPlayerInfo] = useState('Wpisz kod pokoju i swój pseudonim.')
  const [joinCode, setJoinCode] = useState(() => getRoomFromUrl())
  const [nickname, setNickname] = useState(() => getSavedNickname())
  const [snapshot, setSnapshot] = useState<PlayerSnapshot | null>(null)
  const [pendingNotif, setPendingNotif] = useState<MgMessage | null>(null)

  // Sprzątanie połączeń przy wyjściu z ekranu
  useEffect(() => {
    return () => {
      hostManagerRef.current?.destroy()
      playerManagerRef.current?.destroy()
    }
  }, [])

  const hostGameState: GameState = useMemo(
    () => ({
      phase: 'setup',
      round: 1,
      tableType: 'round',
      seatCount: Math.max(4, players.length),
      mgAtTable: true,
      rectEndSeats: 0,
      players,
      deck: createEmptyPiles(),
      discard: createEmptyPiles(),
      aside: [],
      greenCardBgUrl,
      redCardBgUrl: '',
    }),
    [players, greenCardBgUrl],
  )

  // Automatyczna wysyłka przefiltrowanych snapshotów po każdej zmianie listy graczy
  useEffect(() => {
    if (initialMode !== 'host' || hostStatus !== 'open' || !hostManagerRef.current) return
    for (const p of players) {
      if (!p.connected) continue
      const snap = buildPlayerSnapshot(hostGameState, p, GAME_ROLES, cardsCatalog)
      hostManagerRef.current.sendTo(p.token, { type: 'STATE_UPDATE', snapshot: snap })
    }
  }, [initialMode, hostStatus, players, hostGameState, cardsCatalog])

  const startHostRoom = () => {
    if (!hostManagerRef.current) {
      hostManagerRef.current = new HostPeerManager({
        onReady: (code) => {
          setRoomCode(code)
          pushLog(`Utworzono pokój ${code}.`)
        },
        onStatusChange: (status, info) => {
          setHostStatus(status)
          if (info) setHostInfo(info)
        },
        onPlayerJoin: (token, nick) => {
          setPlayers((prev) => {
            const existing = prev.find((p) => p.token === token)
            if (existing) {
              pushLog(`Gracz „${nick}” wrócił do pokoju (miejsce #${existing.seatIndex + 1}).`)
              return prev.map((p) =>
                p.token === token ? { ...p, nickname: nick, connected: true } : p,
              )
            }
            const usedSeats = new Set(prev.map((p) => p.seatIndex))
            let seatIndex = 0
            while (usedSeats.has(seatIndex)) seatIndex++
            // Demo rola tylko pod test: co 2. osoba dostaje Impostora, żeby było widać znaczniki IMP
            const demoRoleId = prev.length === 0 || prev.length === 2 ? 'impostor' : 'crewmate'
            pushLog(`Dołączył „${nick}” (miejsce #${seatIndex + 1}).`)
            return [
              ...prev,
              {
                id: `p-${Date.now().toString(36)}-${seatIndex}`,
                token,
                nickname: nick,
                seatIndex,
                roleId: demoRoleId,
                connected: true,
                hand: [],
                playedCards: [],
                status: createDefaultStatus(),
                messages: [],
              },
            ]
          })
        },
        onPlayerDisconnect: (token) => {
          setPlayers((prev) => {
            const found = prev.find((p) => p.token === token)
            if (found) pushLog(`Rozłączył się „${found.nickname}”.`)
            return prev.map((p) => (p.token === token ? { ...p, connected: false } : p))
          })
        },
        onMessage: (token, msg) => {
          if (msg.type === 'MARK_MESSAGE_READ') {
            setPlayers((prev) => {
              const found = prev.find((p) => p.token === token)
              if (found) pushLog(`„${found.nickname}” odczytał wiadomość od MG.`)
              return prev.map((p) =>
                p.token === token
                  ? {
                      ...p,
                      messages: p.messages.map((m) =>
                        m.id === msg.messageId ? { ...m, read: true } : m,
                      ),
                    }
                  : p,
              )
            })
          }
        },
      })
    }
    hostManagerRef.current.start()
  }

  const sendTestNotification = (target: Player) => {
    if (!hostManagerRef.current) return
    const msg: MgMessage = {
      id: `msg-${Date.now().toString(36)}`,
      text: `Testowa wiadomość dla: ${target.nickname} (zielona karta MG działa!).`,
      timestamp: Date.now(),
      read: false,
    }
    setPlayers((prev) =>
      prev.map((p) =>
        p.id === target.id ? { ...p, messages: [msg, ...p.messages] } : p,
      ),
    )
    const ok = hostManagerRef.current.sendTo(target.token, {
      type: 'NEW_NOTIFICATION',
      message: msg,
      greenCardBgUrl,
    })
    pushLog(
      ok
        ? `Wysłano testowe powiadomienie do „${target.nickname}”.`
        : `Nie udało się wysłać do „${target.nickname}” (offline).`,
    )
  }

  const handleCopy = async (text: string, key: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      window.setTimeout(() => setCopiedKey(null), 1500)
    } catch {
      pushLog('Nie udało się skopiować do schowka.')
    }
  }

  const handlePlayerConnect = () => {
    const cleanCode = normalizeRoomCode(joinCode)
    const cleanNick = nickname.trim()
    setJoinCode(cleanCode)
    if (cleanNick) saveNickname(cleanNick)

    if (!playerManagerRef.current) {
      playerManagerRef.current = new PlayerPeerManager({
        onStatusChange: (status, info) => {
          setPlayerStatus(status)
          if (info) {
            setPlayerInfo(info)
            pushLog(info)
          }
        },
        onMessage: (msg) => {
          if (msg.type === 'STATE_UPDATE') {
            setSnapshot(msg.snapshot)
          } else if (msg.type === 'NEW_NOTIFICATION') {
            setPendingNotif(msg.message)
            pushLog('Odebrano nową wiadomość od MG.')
          } else if (msg.type === 'ERROR') {
            setPlayerInfo(msg.message)
            pushLog(`Błąd od hosta: ${msg.message}`)
          }
        },
      })
    }
    playerManagerRef.current.connect(cleanCode, playerToken, cleanNick)
  }

  const handleMarkRead = () => {
    if (!pendingNotif) return
    playerManagerRef.current?.send({
      type: 'MARK_MESSAGE_READ',
      messageId: pendingNotif.id,
    })
    pushLog('Oznaczono wiadomość jako odczytaną.')
    setPendingNotif(null)
  }

  // ===== WIDOK HOSTA (TEST P2P) =====
  if (initialMode === 'host') {
    const joinUrl = roomCode ? buildJoinUrl(roomCode) : ''
    const statusPillClass =
      hostStatus === 'open'
        ? 'border-emerald-600/70 bg-emerald-950/60 text-emerald-200'
        : hostStatus === 'connecting'
          ? 'border-amber-500/70 bg-amber-950/60 text-amber-200'
          : hostStatus === 'error'
            ? 'border-red-500/70 bg-red-950/60 text-red-200'
            : 'border-noir-border bg-noir-panel text-muted-rose'

    return (
      <div className="min-h-screen bg-noir-bg text-parchment p-3 sm:p-4 flex flex-col gap-3">
        <header className="bg-noir-surface border border-noir-border rounded-xl px-3 py-2.5 flex items-center justify-between gap-3 h-14 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-noir-panel border border-noir-border hover:border-crimson-500 text-xs cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Start
            </button>
            <div className="min-w-0">
              <div className="text-sm font-display font-bold truncate flex items-center gap-1.5">
                <Crown className="w-4 h-4 text-crimson-500 shrink-0" />
                Host P2P — Test sieci (Krok 4)
              </div>
              <div className="text-[11px] text-muted-rose truncate">{hostInfo}</div>
            </div>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs shrink-0 ${statusPillClass}`}
          >
            {hostStatus === 'connecting' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {hostStatus === 'open' && <Wifi className="w-3.5 h-3.5" />}
            {(hostStatus === 'idle' || hostStatus === 'error') && (
              <WifiOff className="w-3.5 h-3.5" />
            )}
            <span>
              {hostStatus === 'open'
                ? 'Online'
                : hostStatus === 'connecting'
                  ? 'Łączenie...'
                  : hostStatus === 'error'
                    ? 'Błąd'
                    : 'Nieaktywny'}
            </span>
          </div>
        </header>

        <main className="flex-1 grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] gap-3 min-h-0">
          {/* Lewy panel: kod pokoju, QR, lista graczy i log */}
          <aside className="bg-noir-surface border border-noir-border rounded-2xl p-4 flex flex-col gap-4">
            <div className="bg-noir-panel border border-noir-border rounded-xl p-4 text-center space-y-3">
              {!roomCode ? (
                <button
                  type="button"
                  onClick={startHostRoom}
                  disabled={hostStatus === 'connecting'}
                  className="w-full py-3 rounded-xl bg-crimson-600 hover:bg-crimson-500 disabled:opacity-50 text-white font-display font-bold tracking-wider text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {hostStatus === 'connecting' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Wifi className="w-4 h-4" />
                  )}
                  Utwórz pokój
                </button>
              ) : (
                <>
                  <div className="text-[11px] uppercase tracking-[0.2em] text-muted-rose">
                    Kod pokoju
                  </div>
                  <div className="text-4xl font-display font-extrabold tracking-[0.25em] text-crimson-glow">
                    {roomCode}
                  </div>
                  <div className="flex justify-center">
                    <div className="bg-white p-2.5 rounded-xl shadow-lg">
                      <QRCodeSVG value={joinUrl} size={136} />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopy(roomCode, 'code')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-noir-surface border border-noir-border hover:border-crimson-500 text-xs cursor-pointer"
                    >
                      {copiedKey === 'code' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedKey === 'code' ? 'Skopiowano' : 'Kopiuj kod'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopy(joinUrl, 'link')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-noir-surface border border-noir-border hover:border-crimson-500 text-xs cursor-pointer"
                    >
                      {copiedKey === 'link' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Link2 className="w-3.5 h-3.5" />
                      )}
                      {copiedKey === 'link' ? 'Skopiowano' : 'Kopiuj link'}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={startHostRoom}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-noir-border hover:border-crimson-600 text-[11px] text-muted-rose hover:text-parchment cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Wygeneruj nowy pokój
                  </button>
                </>
              )}
            </div>

            <div className="space-y-2">
              <div className="text-xs uppercase tracking-wider text-muted-rose flex items-center justify-between">
                <span>Gracze ({players.length})</span>
                <span className="text-[10px] normal-case">Demo: gracz 1 i 3 to Impostorzy</span>
              </div>
              <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                {players.length === 0 ? (
                  <p className="text-xs text-muted-rose/80 py-3 text-center bg-noir-panel/50 rounded-xl border border-dashed border-noir-border">
                    Otwórz drugą kartę przeglądarki, wybierz „Gracz” i wpisz kod pokoju.
                  </p>
                ) : (
                  players.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-noir-panel border border-noir-border text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              p.connected ? 'bg-emerald-400' : 'bg-red-500'
                            }`}
                          />
                          <span className="truncate">{p.nickname}</span>
                        </div>
                        <div className="text-[10px] text-muted-rose">
                          Miejsce #{p.seatIndex + 1} •{' '}
                          {p.roleId === 'impostor' ? 'Impostor' : 'Crewmate'}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!p.connected}
                        onClick={() => sendTestNotification(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-800/70 hover:bg-emerald-700 disabled:opacity-40 text-[11px] text-emerald-50 cursor-pointer shrink-0"
                      >
                        <Send className="w-3 h-3" />
                        Test
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="mt-auto space-y-1.5">
              <div className="text-[11px] uppercase tracking-wider text-muted-rose">
                Log zdarzeń
              </div>
              <div className="bg-noir-bg border border-noir-border rounded-lg p-2.5 text-[11px] font-mono text-muted-rose max-h-36 overflow-y-auto space-y-1">
                {logs.length === 0 ? (
                  <div>Brak zdarzeń.</div>
                ) : (
                  logs.map((entry, idx) => (
                    <div key={idx} className="break-words">
                      {entry}
                    </div>
                  ))
                )}
              </div>
            </div>
          </aside>

          {/* Prawy obszar: podgląd stołu z dołączającymi graczami */}
          <section className="bg-noir-surface/60 border border-noir-border rounded-2xl p-4 flex items-center justify-center min-h-[420px]">
            <GameTable
              tableType="round"
              seatCount={Math.max(4, players.length)}
              viewMode="host"
              mgAtTable
              players={players}
              roles={GAME_ROLES}
              centerTitle={roomCode ? `POKÓJ ${roomCode}` : 'BRAK POKOJU'}
              centerSubtitle={`${players.filter((p) => p.connected).length} online`}
            />
          </section>
        </main>
      </div>
    )
  }

  // ===== WIDOK GRACZA (TEST P2P) =====
  const pStatusClass =
    playerStatus === 'connected'
      ? 'border-emerald-600/70 bg-emerald-950/60 text-emerald-200'
      : playerStatus === 'connecting'
        ? 'border-amber-500/70 bg-amber-950/60 text-amber-200'
        : playerStatus === 'error' || playerStatus === 'disconnected'
          ? 'border-red-500/70 bg-red-950/60 text-red-200'
          : 'border-noir-border bg-noir-panel text-muted-rose'

  return (
    <div className="min-h-screen bg-noir-bg text-parchment p-3 sm:p-4 flex flex-col gap-3">
      {/* Testowe powiadomienie z zieloną kartą na wierzchu */}
      {pendingNotif && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="relative max-w-sm w-full rounded-2xl border-2 border-felt-green-border overflow-hidden shadow-2xl bg-felt-green">
            {greenCardBgUrl && (
              <img
                src={greenCardBgUrl}
                alt="Zielona karta MG"
                className="absolute inset-0 w-full h-full object-cover opacity-35"
              />
            )}
            <div className="relative p-6 text-center space-y-4">
              <div className="text-[11px] uppercase tracking-[0.22em] text-emerald-200 font-bold">
                Wiadomość od MG
              </div>
              <p className="text-base font-semibold text-white drop-shadow">
                {pendingNotif.text}
              </p>
              <button
                type="button"
                onClick={handleMarkRead}
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-noir-bg font-bold text-sm cursor-pointer"
              >
                Zaznacz jako odczytane
              </button>
            </div>
          </div>
        </div>
      )}

      <header className="bg-noir-surface border border-noir-border rounded-xl px-3 py-2.5 flex items-center justify-between gap-3 h-14 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-noir-panel border border-noir-border hover:border-crimson-500 text-xs cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Start
          </button>
          <div className="min-w-0">
            <div className="text-sm font-display font-bold truncate flex items-center gap-1.5">
              <Users className="w-4 h-4 text-crimson-500 shrink-0" />
              Gracz P2P — Test sieci (Krok 4)
            </div>
            <div className="text-[11px] text-muted-rose truncate">{playerInfo}</div>
          </div>
        </div>

        <div
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs shrink-0 ${pStatusClass}`}
        >
          {playerStatus === 'connecting' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {playerStatus === 'connected' && <Wifi className="w-3.5 h-3.5" />}
          {playerStatus !== 'connected' && playerStatus !== 'connecting' && (
            <WifiOff className="w-3.5 h-3.5" />
          )}
          <span>
            {playerStatus === 'connected'
              ? 'Połączono'
              : playerStatus === 'connecting'
                ? 'Łączenie...'
                : playerStatus === 'disconnected'
                  ? 'Rozłączono'
                  : playerStatus === 'error'
                    ? 'Błąd'
                    : 'Offline'}
          </span>
        </div>
      </header>

      {!snapshot ? (
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="max-w-sm w-full bg-noir-surface border border-noir-border rounded-2xl p-6 space-y-4 shadow-2xl">
            <h2 className="text-xl font-display font-bold text-center">Dołącz do pokoju</h2>

            <div>
              <label className="block text-xs text-muted-rose mb-1">Kod pokoju</label>
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
                placeholder="np. K7M4"
                maxLength={6}
                className="w-full px-3 py-2.5 rounded-xl bg-noir-panel border border-noir-border focus:border-crimson-500 focus:outline-none text-center text-lg font-display font-bold tracking-[0.2em]"
              />
            </div>

            <div>
              <label className="block text-xs text-muted-rose mb-1">Twój pseudonim</label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="np. Kasia"
                maxLength={24}
                className="w-full px-3 py-2.5 rounded-xl bg-noir-panel border border-noir-border focus:border-crimson-500 focus:outline-none text-sm"
              />
            </div>

            <button
              type="button"
              onClick={handlePlayerConnect}
              disabled={playerStatus === 'connecting'}
              className="w-full py-3 rounded-xl bg-crimson-600 hover:bg-crimson-500 disabled:opacity-50 text-white font-display font-bold tracking-wider text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {playerStatus === 'connecting' && <Loader2 className="w-4 h-4 animate-spin" />}
              Dołącz
            </button>

            <p className="text-[11px] text-center text-muted-rose">
              Token sesji: <code className="text-parchment/80">{playerToken.slice(-8)}</code>
            </p>
          </div>
        </main>
      ) : (
        <main className="flex-1 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-3">
          <section className="bg-noir-surface/60 border border-noir-border rounded-2xl p-4 flex items-center justify-center min-h-[380px]">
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
              compact={device === 'mobile'}
              centerTitle="POŁĄCZONO P2P"
              centerSubtitle={`Twoja rola: ${snapshot.myRole?.name ?? 'Brak'}`}
            />
          </section>

          <aside className="bg-noir-surface border border-noir-border rounded-2xl p-4 flex flex-col gap-3">
            <div className="bg-noir-panel border border-noir-border rounded-xl p-3 text-xs space-y-1">
              <div className="text-muted-rose">Twoja rola testowa</div>
              <div className="text-base font-display font-bold text-crimson-glow">
                {snapshot.myRole?.name ?? 'Nie przydzielono'}
              </div>
              <div className="text-[11px] text-muted-rose">
                Widzisz innych Impostorów: {snapshot.knownImpostorIds.length}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                playerManagerRef.current?.destroy()
                setSnapshot(null)
                setPlayerStatus('disconnected')
                setPlayerInfo('Rozłączono ręcznie.')
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-noir-panel border border-noir-border hover:border-red-500 text-xs text-red-200 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Rozłącz
            </button>

            <div className="mt-auto bg-noir-bg border border-noir-border rounded-lg p-2.5 text-[11px] font-mono text-muted-rose max-h-40 overflow-y-auto space-y-1">
              {logs.length === 0 ? (
                <div>Brak zdarzeń.</div>
              ) : (
                logs.map((entry, idx) => (
                  <div key={idx} className="break-words">
                    {entry}
                  </div>
                ))
              )}
            </div>
          </aside>
        </main>
      )}
    </div>
  )
}