import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Loader2, Monitor, Smartphone, Users } from 'lucide-react'
import type {
  CardDefinition,
  CardInstance,
  DeviceType,
  MgMessage,
  PlayerSnapshot,
} from '../../types/game'
import {
  PlayerPeerManager,
  getOrCreatePlayerToken,
  getRoomFromUrl,
  getSavedNickname,
  normalizeRoomCode,
  saveNickname,
  type PlayerNetStatus,
} from '../../network/peerService'
import GreenNotificationModal from '../shared/GreenNotificationModal'
import CardViewer from '../shared/CardViewer'
import PlayerMobile from './PlayerMobile'
import PlayerDesktop from './PlayerDesktop'
import GameSummaryView from '../shared/GameSummaryView'

interface PlayerAppProps {
  device: DeviceType
  onChangeDevice: (device: DeviceType) => void
  onBackToStart: () => void
}

export default function PlayerApp({
  device,
  onChangeDevice,
  onBackToStart,
}: PlayerAppProps) {
  const managerRef = useRef<PlayerPeerManager | null>(null)
  const playerToken = useMemo(() => getOrCreatePlayerToken(), [])

  const [joinCode, setJoinCode] = useState(() => getRoomFromUrl())
  const [nickname, setNickname] = useState(() => getSavedNickname())
  const [netStatus, setNetStatus] = useState<PlayerNetStatus>('idle')
  const [netInfo, setNetInfo] = useState('Wpisz kod pokoju od Mistrza Gry oraz swój pseudonim.')

  const [snapshot, setSnapshot] = useState<PlayerSnapshot | null>(null)
  const [liveNotifications, setLiveNotifications] = useState<MgMessage[]>([])
  const [locallyReadIds, setLocallyReadIds] = useState<string[]>([])
  const [manualOpenMessageId, setManualOpenMessageId] = useState<string | null>(null)
  const [liveGreenBg, setLiveGreenBg] = useState('')

  const [openedCard, setOpenedCard] = useState<{
    instance: CardInstance
    card: CardDefinition
    editable: boolean
  } | null>(null)

  useEffect(() => {
    return () => {
      managerRef.current?.destroy()
      managerRef.current = null
    }
  }, [])

  const connect = (codeToUse: string, nickToUse: string) => {
    const cleanCode = normalizeRoomCode(codeToUse)
    const cleanNick = nickToUse.trim()
    setJoinCode(cleanCode)
    if (cleanNick) saveNickname(cleanNick)

    if (!managerRef.current) {
      managerRef.current = new PlayerPeerManager({
        onStatusChange: (status, info) => {
          setNetStatus(status)
          if (info) setNetInfo(info)
        },
        onMessage: (msg) => {
          if (msg.type === 'STATE_UPDATE') {
            setSnapshot(msg.snapshot)
            if (msg.snapshot.greenCardBgUrl) {
              setLiveGreenBg(msg.snapshot.greenCardBgUrl)
            }
          } else if (msg.type === 'NEW_NOTIFICATION') {
            if (msg.greenCardBgUrl) setLiveGreenBg(msg.greenCardBgUrl)
            setLiveNotifications((prev) =>
              prev.some((m) => m.id === msg.message.id) ? prev : [...prev, msg.message],
            )
          } else if (msg.type === 'ERROR') {
            setNetInfo(msg.message)
          }
        },
      })
    }

    managerRef.current.connect(cleanCode, playerToken, cleanNick)
  }

  const unreadQueue = useMemo(() => {
    const readSet = new Set(locallyReadIds)
    const byId = new Map<string, MgMessage>()

    for (const m of liveNotifications) {
      if (!readSet.has(m.id)) byId.set(m.id, m)
    }
    if (snapshot) {
      for (const m of snapshot.myMessages) {
        if (!m.read && !readSet.has(m.id)) byId.set(m.id, m)
      }
    }
    return Array.from(byId.values()).sort((a, b) => a.timestamp - b.timestamp)
  }, [liveNotifications, snapshot, locallyReadIds])

  const activeMessage = useMemo(() => {
    if (unreadQueue.length > 0) return unreadQueue[0]
    if (manualOpenMessageId && snapshot) {
      return snapshot.myMessages.find((m) => m.id === manualOpenMessageId) ?? null
    }
    return null
  }, [unreadQueue, manualOpenMessageId, snapshot])

  const handleMarkRead = (msg: MgMessage) => {
    if (manualOpenMessageId === msg.id && unreadQueue.length === 0) {
      setManualOpenMessageId(null)
      return
    }
    setLocallyReadIds((prev) => (prev.includes(msg.id) ? prev : [...prev, msg.id]))
    managerRef.current?.send({ type: 'MARK_MESSAGE_READ', messageId: msg.id })
  }

  const handleSaveDraft = (instanceId: string, values: Record<string, string | boolean>) => {
    managerRef.current?.send({ type: 'UPDATE_CARD_DRAFT', instanceId, values })
  }

  const handleSubmitCard = (instanceId: string, values: Record<string, string | boolean>) => {
    managerRef.current?.send({ type: 'PLAY_CARD', instanceId, values })
  }

  const handleLeave = () => {
    managerRef.current?.destroy()
    managerRef.current = null
    setSnapshot(null)
    setLiveNotifications([])
    setLocallyReadIds([])
    setNetStatus('idle')
    setNetInfo('Opuszczono pokój.')
  }

  if (!snapshot) {
    return (
      <div className="min-h-screen bg-noir-bg text-parchment p-4 flex flex-col items-center justify-center relative">
        <button
          type="button"
          onClick={onBackToStart}
          className="absolute top-4 left-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-noir-surface border border-noir-border hover:border-crimson-500 text-xs cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Start
        </button>

        <div className="max-w-sm w-full bg-noir-surface border border-noir-border rounded-2xl p-6 shadow-2xl space-y-4">
          <div className="text-center">
            <Users className="w-9 h-9 text-crimson-500 mx-auto mb-2" />
            <h1 className="text-2xl font-display font-bold">Dołącz do gry</h1>
            <p className="text-xs text-muted-rose mt-1">{netInfo}</p>
          </div>

          <div>
            <label className="block text-xs text-muted-rose mb-1">Kod pokoju</label>
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
              placeholder="np. K7M4"
              maxLength={6}
              className="w-full px-3 py-2.5 rounded-xl bg-noir-panel border border-noir-border focus:border-crimson-500 focus:outline-none text-center text-xl font-display font-bold tracking-[0.25em]"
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
              onKeyDown={(e) => {
                if (e.key === 'Enter') connect(joinCode, nickname)
              }}
              className="w-full px-3 py-2.5 rounded-xl bg-noir-panel border border-noir-border focus:border-crimson-500 focus:outline-none text-sm"
            />
          </div>

          <button
            type="button"
            disabled={netStatus === 'connecting'}
            onClick={() => connect(joinCode, nickname)}
            className="w-full py-3 rounded-xl bg-crimson-600 hover:bg-crimson-500 disabled:opacity-50 text-white font-display font-bold tracking-wider text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {netStatus === 'connecting' && <Loader2 className="w-4 h-4 animate-spin" />}
            Dołącz do pokoju
          </button>

          <div className="space-y-1.5 pt-1">
            <div className="text-[11px] text-center text-muted-rose">
              Wybierz widok urządzenia
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => onChangeDevice('mobile')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border transition cursor-pointer ${
                  device === 'mobile'
                    ? 'bg-crimson-600/35 border-crimson-500 text-parchment font-semibold'
                    : 'bg-noir-panel border-noir-border text-muted-rose hover:text-parchment'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                Telefon
              </button>
              <button
                type="button"
                onClick={() => onChangeDevice('desktop')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border transition cursor-pointer ${
                  device === 'desktop'
                    ? 'bg-crimson-600/35 border-crimson-500 text-parchment font-semibold'
                    : 'bg-noir-panel border-noir-border text-muted-rose hover:text-parchment'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                Laptop / Tablet
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (snapshot.phase === 'finished' && snapshot.summary) {
    return (
      <GameSummaryView
        mode="player"
        summary={snapshot.summary}
        tableType={snapshot.tableType}
        seatCount={snapshot.seatCount}
        mgAtTable={snapshot.mgAtTable}
        rectEndSeats={snapshot.rectEndSeats}
        rectSideCounts={snapshot.rectSideCounts}
        players={snapshot.revealedPlayers ?? []}
        myPlayerId={snapshot.myPlayerId}
        onLeave={handleLeave}
      />
    )
  }

  const greenBg = liveGreenBg || snapshot.greenCardBgUrl

  return (
    <>
      {device === 'mobile' ? (
        <PlayerMobile
          snapshot={snapshot}
          netStatus={netStatus}
          onReconnect={() => connect(joinCode, nickname)}
          onLeave={handleLeave}
          onOpenCard={(instance, card, editable) =>
            setOpenedCard({ instance, card, editable })
          }
          onOpenMessage={(id) => setManualOpenMessageId(id)}
        />
      ) : (
        <PlayerDesktop
          snapshot={snapshot}
          netStatus={netStatus}
          onReconnect={() => connect(joinCode, nickname)}
          onLeave={handleLeave}
          onOpenCard={(instance, card, editable) =>
            setOpenedCard({ instance, card, editable })
          }
          onOpenMessage={(id) => setManualOpenMessageId(id)}
        />
      )}

      {openedCard && (
        <CardViewer
          card={openedCard.card}
          initialValues={openedCard.instance.values}
          editable={openedCard.editable}
          submitted={openedCard.instance.submitted}
          onSaveDraft={(vals) => handleSaveDraft(openedCard.instance.instanceId, vals)}
          onSubmit={(vals) => handleSubmitCard(openedCard.instance.instanceId, vals)}
          onClose={() => setOpenedCard(null)}
        />
      )}

      {activeMessage && (
        <GreenNotificationModal
          message={activeMessage}
          greenCardBgUrl={greenBg}
          redCardBgUrl={snapshot.redCardBgUrl}
          remainingCount={Math.max(0, unreadQueue.length - 1)}
          onMarkRead={() => handleMarkRead(activeMessage)}
        />
      )}
    </>
  )
}