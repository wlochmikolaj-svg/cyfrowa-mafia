import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  CardDefinition,
  CardsDatabase,
  DeckCategory,
  GameState,
  GameSummary,
  MgMessage,
  Player,
  PlayerStatus,
  RevealedPlayerView,
  TableType,
} from '../../types/game'
import { GAME_ROLES, getRoleById } from '../../data/roles'
import {
  HostPeerManager,
  buildPlayerSnapshot,
  type HostNetStatus,
} from '../../network/peerService'
import {
  buildShuffledDecks,
  createDefaultStatus,
  createEmptyPiles,
  hasAnyCardsInGame,
  makeId,
  movePlayerAtTable,
  shuffle,
} from '../../utils/gameHelpers'
import {
  computeDefaultRectSideCounts,
  normalizeRectSideCounts,
} from '../table/tableUtils'
import type { MoveInsertTarget } from '../table/GameTable'
import HostSetup from './HostSetup'
import HostGame from './HostGame'
import EndGameModal from './EndGameModal'
import GameSummaryView from '../shared/GameSummaryView'

interface HostAppProps {
  onBackToStart: () => void
}

const HOST_SESSION_KEY = 'mafia_host_session_v1'

interface SavedHostSession {
  roomCode: string
  gameState: GameState
}

function createInitialGameState(): GameState {
  const seatCount = 8
  return {
    phase: 'setup',
    round: 1,
    tableType: 'round',
    seatCount,
    mgAtTable: true,
    rectEndSeats: 0,
    rectSideCounts: computeDefaultRectSideCounts(seatCount, true, 0),
    players: [],
    deck: createEmptyPiles(),
    discard: createEmptyPiles(),
    aside: [],
    greenCardBgUrl: '',
	redCardBgUrl: ''
  }
}

function readSavedSession(): SavedHostSession | null {
  try {
    const raw = localStorage.getItem(HOST_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SavedHostSession>
    if (!parsed.roomCode || !parsed.gameState || !Array.isArray(parsed.gameState.players)) {
      return null
    }
    return parsed as SavedHostSession
  } catch {
    return null
  }
}

export default function HostApp({ onBackToStart }: HostAppProps) {
  const [cardsCatalog, setCardsCatalog] = useState<CardDefinition[]>([])
  const [gameState, setGameState] = useState<GameState>(() => createInitialGameState())
  const [roomCode, setRoomCode] = useState('')
  const [hostStatus, setHostStatus] = useState<HostNetStatus>('idle')
  const [hostInfo, setHostInfo] = useState('Uruchamianie pokoju P2P...')
  const [savedSession, setSavedSession] = useState<SavedHostSession | null>(() =>
    readSavedSession(),
  )
  const [persistenceActive, setPersistenceActive] = useState(false)
  const [showSummaryEditModal, setShowSummaryEditModal] = useState(false)

  const hostManagerRef = useRef<HostPeerManager | null>(null)
  const gameStateRef = useRef(gameState)
  const cardsCatalogRef = useRef(cardsCatalog)

  gameStateRef.current = gameState
  cardsCatalogRef.current = cardsCatalog

  // Wczytaj bazę kart
  useEffect(() => {
    let cancelled = false
    fetch(`/cards/cards.json?t=${Date.now()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Partial<CardsDatabase> | null) => {
        if (cancelled || !data) return
        const cards = Array.isArray(data.cards) ? data.cards : []
        const greenBg = typeof data.greenCardBgUrl === 'string' ? data.greenCardBgUrl : ''
        setCardsCatalog(cards)
        setGameState((prev) => ({
          ...prev,
          greenCardBgUrl: greenBg || prev.greenCardBgUrl,
		  redCardBgUrl: typeof data.redCardBgUrl === 'string' ? data.redCardBgUrl : ''
        }))
      })
      .catch(() => {
        // brak zapisanej bazy kart — gra nadal działa
      })
    return () => {
      cancelled = true
    }
  }, [])

  const getOrCreateManager = useCallback(() => {
    if (hostManagerRef.current) return hostManagerRef.current
    const manager = new HostPeerManager({
      onReady: (code) => {
        setRoomCode(code)
      },
      onStatusChange: (status, info) => {
        setHostStatus(status)
        if (info) setHostInfo(info)
      },
      onPlayerJoin: (token, nickname) => {
        setGameState((prev) => {
          const existing = prev.players.find((p) => p.token === token)
          if (existing) {
            return {
              ...prev,
              players: prev.players.map((p) =>
                p.token === token ? { ...p, nickname, connected: true } : p,
              ),
            }
          }

          const usedSeats = new Set(prev.players.map((p) => p.seatIndex))
          let seatIndex = 0
          while (usedSeats.has(seatIndex)) seatIndex++
          const nextSeatCount = Math.max(prev.seatCount, seatIndex + 1)

          const newPlayer: Player = {
            id: makeId('plr'),
            token,
            nickname,
            seatIndex,
            roleId: null,
            connected: true,
            hand: [],
            playedCards: [],
            status: createDefaultStatus(),
            messages: [],
          }

          return {
            ...prev,
            seatCount: nextSeatCount,
            rectSideCounts:
              nextSeatCount !== prev.seatCount
                ? computeDefaultRectSideCounts(nextSeatCount, prev.mgAtTable, prev.rectEndSeats)
                : prev.rectSideCounts,
            players: [...prev.players, newPlayer],
          }
        })
      },
      onPlayerDisconnect: (token) => {
        setGameState((prev) => ({
          ...prev,
          players: prev.players.map((p) =>
            p.token === token ? { ...p, connected: false } : p,
          ),
        }))
      },
      onMessage: (token, msg) => {
        if (msg.type === 'UPDATE_CARD_DRAFT') {
          setGameState((prev) => ({
            ...prev,
            players: prev.players.map((p) => {
              if (p.token !== token) return p
              return {
                ...p,
                hand: p.hand.map((c) =>
                  c.instanceId === msg.instanceId ? { ...c, values: msg.values } : c,
                ),
              }
            }),
          }))
        } else if (msg.type === 'PLAY_CARD') {
          setGameState((prev) => ({
            ...prev,
            players: prev.players.map((p) => {
              if (p.token !== token) return p
              const target = p.hand.find((c) => c.instanceId === msg.instanceId)
              if (!target) return p
              return {
                ...p,
                hand: p.hand.filter((c) => c.instanceId !== msg.instanceId),
                playedCards: [
                  { ...target, values: msg.values, submitted: true },
                  ...p.playedCards,
                ],
              }
            }),
          }))
        } else if (msg.type === 'MARK_MESSAGE_READ') {
          setGameState((prev) => ({
            ...prev,
            players: prev.players.map((p) => {
              if (p.token !== token) return p
              return {
                ...p,
                messages: p.messages.map((m) =>
                  m.id === msg.messageId ? { ...m, read: true } : m,
                ),
              }
            }),
          }))
        }
      },
    })
    hostManagerRef.current = manager
    return manager
  }, [])

  // Start pokoju po wejściu (czyste ID, z opcją wznowienia zapisanej sesji)
  useEffect(() => {
    const manager = getOrCreateManager()
    manager.start()

    const handleBeforeUnload = () => {
      manager.destroy()
    }
    window.addEventListener('beforeunload', handleBeforeUnload)

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
      manager.destroy()
      hostManagerRef.current = null
    }
  }, [getOrCreateManager])

  // Auto-zapis stanu Hosta w localStorage (ochrona przed przypadkowym F5)
  useEffect(() => {
    if (!roomCode) return
    if (!persistenceActive && gameState.players.length === 0) return
    try {
      const payload: SavedHostSession = { roomCode, gameState }
      localStorage.setItem(HOST_SESSION_KEY, JSON.stringify(payload))
    } catch {
      // ignoruj błąd limitu storage
    }
  }, [roomCode, gameState, persistenceActive])

  // Automatyczna wysyłka przefiltrowanych snapshotów do wszystkich podłączonych graczy
  useEffect(() => {
    if (hostStatus !== 'open' || !hostManagerRef.current) return
    for (const p of gameState.players) {
      if (!p.connected) continue
      const snapshot = buildPlayerSnapshot(gameState, p, GAME_ROLES, cardsCatalog)
      hostManagerRef.current.sendTo(p.token, { type: 'STATE_UPDATE', snapshot })
    }
  }, [hostStatus, gameState, cardsCatalog])

  const rectSideCounts = useMemo(
    () =>
      normalizeRectSideCounts(
        gameState.seatCount,
        gameState.mgAtTable,
        gameState.rectEndSeats,
        gameState.rectSideCounts,
      ),
    [gameState.seatCount, gameState.mgAtTable, gameState.rectEndSeats, gameState.rectSideCounts],
  )

  const cardsEnabledCount = useMemo(
    () =>
      cardsCatalog.reduce(
        (sum, c) => (c.enabled && c.category !== 'token' ? sum + Math.max(0, c.copies) : sum),
        0,
      ),
    [cardsCatalog],
  )

  const handleResumeSaved = () => {
    if (!savedSession) return
    const restored: GameState = {
      ...savedSession.gameState,
      players: savedSession.gameState.players.map((p) => ({ ...p, connected: false })),
      greenCardBgUrl: gameStateRef.current.greenCardBgUrl || savedSession.gameState.greenCardBgUrl,
    }
    setGameState(restored)
    setPersistenceActive(true)
    setSavedSession(null)
    getOrCreateManager().start(savedSession.roomCode)
  }

  const handleDiscardSaved = () => {
    localStorage.removeItem(HOST_SESSION_KEY)
    setSavedSession(null)
    setPersistenceActive(true)
  }

  const handleRegenerateRoom = () => {
    setPersistenceActive(true)
    setSavedSession(null)
    getOrCreateManager().start()
  }

  const handleChangeTableType = (tableType: TableType) => {
    setGameState((prev) => ({ ...prev, tableType }))
  }

  const handleChangeMgAtTable = (mgAtTable: boolean) => {
    setGameState((prev) => {
      const nextEnd = mgAtTable && prev.rectEndSeats > 1 ? 1 : prev.rectEndSeats
      return {
        ...prev,
        mgAtTable,
        rectEndSeats: nextEnd,
        rectSideCounts: computeDefaultRectSideCounts(prev.seatCount, mgAtTable, nextEnd),
      }
    })
  }

  const handleChangeSeatCount = (rawCount: number) => {
    setGameState((prev) => {
      const minSeats = Math.max(3, prev.players.length)
      const nextCount = Math.max(minSeats, Math.min(14, rawCount || minSeats))
      const nextPlayers = prev.players
        .slice()
        .sort((a, b) => a.seatIndex - b.seatIndex)
        .map((p, idx) => ({
          ...p,
          seatIndex: p.seatIndex < nextCount ? p.seatIndex : idx,
        }))
      return {
        ...prev,
        seatCount: nextCount,
        rectSideCounts: computeDefaultRectSideCounts(
          nextCount,
          prev.mgAtTable,
          prev.rectEndSeats,
        ),
        players: nextPlayers,
      }
    })
  }

  const handleChangeEndSeatsPreset = (opt: number) => {
    setGameState((prev) => ({
      ...prev,
      rectEndSeats: opt,
      rectSideCounts: computeDefaultRectSideCounts(prev.seatCount, prev.mgAtTable, opt),
    }))
  }

  const handleMoveInsert = (sourceSeat: number, target: MoveInsertTarget) => {
    setGameState((prev) => {
      const moved = movePlayerAtTable({
        players: prev.players,
        seatCount: prev.seatCount,
        mgAtTable: prev.mgAtTable,
        rectEndSeats: prev.rectEndSeats,
        rectSideCounts: prev.rectSideCounts,
        sourceSeat,
        target,
      })
      return {
        ...prev,
        players: moved.players,
        rectSideCounts: moved.rectSideCounts,
      }
    })
  }

  const handleRemovePlayer = (playerId: string) => {
    setGameState((prev) => ({
      ...prev,
      players: prev.players
        .filter((p) => p.id !== playerId)
        .map((p) => (p.patronTargetId === playerId ? { ...p, patronTargetId: null } : p)),
    }))
  }

  const handleAssignRolesMap = (assignments: Record<string, string | null>) => {
    setGameState((prev) => ({
      ...prev,
      players: prev.players.map((p) => {
        if (!Object.prototype.hasOwnProperty.call(assignments, p.id)) return p
        const nextRoleId = assignments[p.id]
        return {
          ...p,
          roleId: nextRoleId,
          patronTargetId: nextRoleId === 'patron' ? (p.patronTargetId ?? null) : null,
        }
      }),
    }))
  }

  const handleAssignPatronTarget = (patronId: string, targetId: string | null) => {
    setGameState((prev) => ({
      ...prev,
      players: prev.players.map((p) =>
        p.id === patronId
          ? { ...p, patronTargetId: targetId === patronId ? null : targetId }
          : p,
      ),
    }))
  }

  const handleRandomizePatronTarget = (patronId: string) => {
    setGameState((prev) => {
      const candidates = prev.players.filter((p) => p.id !== patronId)
      if (candidates.length === 0) return prev
      const takenByOthers = new Set(
        prev.players
          .filter((p) => p.id !== patronId && p.roleId === 'patron' && p.patronTargetId)
          .map((p) => p.patronTargetId as string),
      )
      const preferred = candidates.filter((p) => !takenByOthers.has(p.id))
      const pool = preferred.length > 0 ? preferred : candidates
      const rand = new Uint32Array(1)
      crypto.getRandomValues(rand)
      const picked = pool[rand[0] % pool.length]
      return {
        ...prev,
        players: prev.players.map((p) =>
          p.id === patronId ? { ...p, patronTargetId: picked.id } : p,
        ),
      }
    })
  }

  const handleStartGame = () => {
    setPersistenceActive(true)
    setSavedSession(null)
    setGameState((prev) => {
      const hasCards = hasAnyCardsInGame(prev.deck, prev.discard, prev.aside, prev.players)
      return {
        ...prev,
        phase: 'playing',
        deck: hasCards ? prev.deck : buildShuffledDecks(cardsCatalogRef.current),
      }
    })
  }

  const handleResetGame = (backToSetup = false) => {
    setShowSummaryEditModal(false)
    setGameState((prev) => ({
      ...prev,
      phase: backToSetup ? 'setup' : prev.phase,
      round: 1,
      summary: null,
      deck: buildShuffledDecks(cardsCatalogRef.current),
      discard: createEmptyPiles(),
      aside: [],
      players: prev.players.map((p) => ({
        ...p,
        hand: [],
        playedCards: [],
        status: createDefaultStatus(),
        messages: [],
        patronTargetId: null,
      })),
    }))
  }

  const handleFinishGame = (summary: GameSummary) => {
    setShowSummaryEditModal(false)
    setGameState((prev) => ({
      ...prev,
      phase: 'finished',
      round: summary.dayCount,
      summary,
    }))
  }

  const handleReopenGame = () => {
    setShowSummaryEditModal(false)
    setGameState((prev) => ({
      ...prev,
      phase: 'playing',
      summary: null,
    }))
  }

  const handleApplyDrawEffects = (
    tab: 'terrorist' | 'pacifist',
    pickedPlayerIds: string[],
  ) => {
    if (pickedPlayerIds.length === 0) return
    const idSet = new Set(pickedPlayerIds)
    setGameState((prev) => ({
      ...prev,
      players: prev.players.map((p) => {
        if (!idSet.has(p.id)) return p
        if (tab === 'terrorist') {
          return { ...p, status: { ...p.status, alive: false } }
        }
        return { ...p, status: { ...p.status, doubleVote: true } }
      }),
    }))
  }

  const handleSendMessage = (
    playerId: string,
    text: string,
    tone: 'green' | 'red' = 'green',
  ) => {
    const target = gameStateRef.current.players.find((p) => p.id === playerId)
    if (!target) return
    const msg: MgMessage = {
      id: makeId('msg'),
      text,
      timestamp: Date.now(),
      read: false,
      tone,
    }
    setGameState((prev) => ({
      ...prev,
      players: prev.players.map((p) =>
        p.id === playerId ? { ...p, messages: [msg, ...p.messages] } : p,
      ),
    }))
    hostManagerRef.current?.sendTo(target.token, {
      type: 'NEW_NOTIFICATION',
      message: msg,
      greenCardBgUrl: gameStateRef.current.greenCardBgUrl,
    })
  }

  const handleDrawRandomCardToPlayer = (playerId: string, category: DeckCategory) => {
    setGameState((prev) => {
      const pile = prev.deck[category]
      if (pile.length === 0) return prev
      const [drawn, ...rest] = pile
      return {
        ...prev,
        deck: { ...prev.deck, [category]: rest },
        players: prev.players.map((p) =>
          p.id === playerId
            ? { ...p, hand: [...p.hand, { ...drawn, values: {}, submitted: false }] }
            : p,
        ),
      }
    })
  }

  const handleGiveSpecificCardToPlayer = (playerId: string, cardId: string) => {
    const newInst = {
      instanceId: makeId('ci'),
      cardId,
      values: {},
      submitted: false,
    }
    setGameState((prev) => ({
      ...prev,
      players: prev.players.map((p) =>
        p.id === playerId ? { ...p, hand: [...p.hand, newInst] } : p,
      ),
    }))
  }

  const getDeckCategoryForCard = (cardId: string): DeckCategory | null => {
    const card = cardsCatalogRef.current.find((c) => c.id === cardId)
    if (!card || card.category === 'token') return null
    return card.category
  }

  const handleMoveCardToDiscard = (
    playerId: string,
    instanceId: string,
    from: 'hand' | 'played',
  ) => {
    setGameState((prev) => {
      const player = prev.players.find((p) => p.id === playerId)
      if (!player) return prev
      const list = from === 'played' ? player.playedCards : player.hand
      const cardInst = list.find((c) => c.instanceId === instanceId)
      if (!cardInst) return prev
      const cleaned = { ...cardInst, values: {}, submitted: false }
      const cat = getDeckCategoryForCard(cardInst.cardId)

      return {
        ...prev,
        discard: cat ? { ...prev.discard, [cat]: [cleaned, ...prev.discard[cat]] } : prev.discard,
        aside: cat ? prev.aside : [cleaned, ...prev.aside],
        players: prev.players.map((p) => {
          if (p.id !== playerId) return p
          return from === 'played'
            ? { ...p, playedCards: p.playedCards.filter((c) => c.instanceId !== instanceId) }
            : { ...p, hand: p.hand.filter((c) => c.instanceId !== instanceId) }
        }),
      }
    })
  }

  const handleMoveCardToAside = (
    playerId: string,
    instanceId: string,
    from: 'hand' | 'played',
  ) => {
    setGameState((prev) => {
      const player = prev.players.find((p) => p.id === playerId)
      if (!player) return prev
      const list = from === 'played' ? player.playedCards : player.hand
      const cardInst = list.find((c) => c.instanceId === instanceId)
      if (!cardInst) return prev
      const cleaned = { ...cardInst, values: {}, submitted: false }

      return {
        ...prev,
        aside: [cleaned, ...prev.aside],
        players: prev.players.map((p) => {
          if (p.id !== playerId) return p
          return from === 'played'
            ? { ...p, playedCards: p.playedCards.filter((c) => c.instanceId !== instanceId) }
            : { ...p, hand: p.hand.filter((c) => c.instanceId !== instanceId) }
        }),
      }
    })
  }

  const handleReturnCardToHand = (playerId: string, instanceId: string) => {
    setGameState((prev) => ({
      ...prev,
      players: prev.players.map((p) => {
        if (p.id !== playerId) return p
        const cardInst = p.playedCards.find((c) => c.instanceId === instanceId)
        if (!cardInst) return p
        const cleaned = { ...cardInst, values: {}, submitted: false }
        return {
          ...p,
          playedCards: p.playedCards.filter((c) => c.instanceId !== instanceId),
          hand: [...p.hand, cleaned],
        }
      }),
    }))
  }

  const handleShuffleDiscardIntoDeck = (category: DeckCategory) => {
    setGameState((prev) => ({
      ...prev,
      deck: {
        ...prev.deck,
        [category]: shuffle([
          ...prev.deck[category].map((c) => ({ ...c, values: {}, submitted: false })),
          ...prev.discard[category].map((c) => ({ ...c, values: {}, submitted: false })),
        ]),
      },
      discard: { ...prev.discard, [category]: [] },
    }))
  }

  const handleReturnAsideCardToDeck = (instanceId: string) => {
    setGameState((prev) => {
      const cardInst = prev.aside.find((c) => c.instanceId === instanceId)
      if (!cardInst) return prev
      const cat = getDeckCategoryForCard(cardInst.cardId)
      if (!cat) return prev
      return {
        ...prev,
        aside: prev.aside.filter((c) => c.instanceId !== instanceId),
        deck: {
          ...prev.deck,
          [cat]: shuffle([...prev.deck[cat], { ...cardInst, values: {}, submitted: false }]),
        },
      }
    })
  }

  const handleGiveAsideCardToPlayer = (instanceId: string, playerId: string) => {
    setGameState((prev) => {
      const cardInst = prev.aside.find((c) => c.instanceId === instanceId)
      if (!cardInst) return prev
      return {
        ...prev,
        aside: prev.aside.filter((c) => c.instanceId !== instanceId),
        players: prev.players.map((p) =>
          p.id === playerId
            ? { ...p, hand: [...p.hand, { ...cardInst, values: {}, submitted: false }] }
            : p,
        ),
      }
    })
  }

  const handleMoveAsideCardToDiscard = (instanceId: string) => {
    setGameState((prev) => {
      const cardInst = prev.aside.find((c) => c.instanceId === instanceId)
      if (!cardInst) return prev
      const cat = getDeckCategoryForCard(cardInst.cardId)
      if (!cat) return prev
      return {
        ...prev,
        aside: prev.aside.filter((c) => c.instanceId !== instanceId),
        discard: {
          ...prev.discard,
          [cat]: [{ ...cardInst, values: {}, submitted: false }, ...prev.discard[cat]],
        },
      }
    })
  }

    if (gameState.phase === 'finished' && gameState.summary) {
    const revealed: RevealedPlayerView[] = gameState.players.map((p) => {
      const role = getRoleById(p.roleId)
      return {
        id: p.id,
        nickname: p.nickname,
        seatIndex: p.seatIndex,
        connected: p.connected,
        roleId: p.roleId,
        roleName: role?.name ?? null,
        faction: role?.faction ?? null,
        status: p.status,
        patronTargetId: p.patronTargetId ?? null,
        handCount: p.hand.length,
      }
    })
    return (
      <>
        <GameSummaryView
          mode="host"
          summary={gameState.summary}
          tableType={gameState.tableType}
          seatCount={gameState.seatCount}
          mgAtTable={gameState.mgAtTable}
          rectEndSeats={gameState.rectEndSeats}
          rectSideCounts={rectSideCounts}
          players={revealed}
          onBackToGame={handleReopenGame}
          onEditSummary={() => setShowSummaryEditModal(true)}
          onNewGame={() => handleResetGame(true)}
        />
        {showSummaryEditModal && (
          <EndGameModal
            players={gameState.players}
            initialDayCount={gameState.summary.dayCount}
            initialSummary={gameState.summary}
            onConfirm={handleFinishGame}
            onClose={() => setShowSummaryEditModal(false)}
          />
        )}
      </>
    )
  }

  if (gameState.phase === 'playing') {
    return (
      <HostGame
        gameState={gameState}
        roomCode={roomCode}
        cardsCatalog={cardsCatalog}
        rectSideCounts={rectSideCounts}
        onOpenSetup={() => setGameState((prev) => ({ ...prev, phase: 'setup' }))}
        onResetGame={() => handleResetGame(false)}
        onAssignPatronTarget={handleAssignPatronTarget}
        onRandomizePatronTarget={handleRandomizePatronTarget}
        onReturnCardToHand={handleReturnCardToHand}
        onFinishGame={handleFinishGame}
        onChangeRound={(delta) =>
          setGameState((prev) => ({ ...prev, round: Math.max(1, prev.round + delta) }))
        }
        onMoveInsert={handleMoveInsert}
        onUpdatePlayerRole={(playerId, roleId) =>
          handleAssignRolesMap({ [playerId]: roleId })
        }
        onTogglePlayerStatus={(playerId, key: keyof PlayerStatus) =>
          setGameState((prev) => ({
            ...prev,
            players: prev.players.map((p) =>
              p.id === playerId
                ? { ...p, status: { ...p.status, [key]: !p.status[key] } }
                : p,
            ),
          }))
        }
        onSendMessage={handleSendMessage}
        onDrawRandomCardToPlayer={handleDrawRandomCardToPlayer}
        onGiveSpecificCardToPlayer={handleGiveSpecificCardToPlayer}
        onMoveCardToDiscard={handleMoveCardToDiscard}
        onMoveCardToAside={handleMoveCardToAside}
        onShuffleDiscardIntoDeck={handleShuffleDiscardIntoDeck}
        onReturnAsideCardToDeck={handleReturnAsideCardToDeck}
        onGiveAsideCardToPlayer={handleGiveAsideCardToPlayer}
        onMoveAsideCardToDiscard={handleMoveAsideCardToDiscard}
        onApplyDrawEffects={handleApplyDrawEffects}
        onRebuildDecks={() =>
		
          setGameState((prev) => ({
            ...prev,
            deck: buildShuffledDecks(cardsCatalogRef.current),
            discard: createEmptyPiles(),
            aside: [],
          }))
        }
      />
    )
  }

  return (
    <HostSetup
      gameState={gameState}
      roomCode={roomCode}
      hostStatus={hostStatus}
      hostInfo={hostInfo}
      savedResumeInfo={
        savedSession
          ? {
              roomCode: savedSession.roomCode,
              playerCount: savedSession.gameState.players.length,
              phase: savedSession.gameState.phase,
            }
          : null
      }
      onResumeSaved={handleResumeSaved}
      onDiscardSaved={handleDiscardSaved}
      onRegenerateRoom={handleRegenerateRoom}
      onBackToStart={onBackToStart}
      onChangeTableType={handleChangeTableType}
      onChangeMgAtTable={handleChangeMgAtTable}
      onChangeSeatCount={handleChangeSeatCount}
      onChangeEndSeatsPreset={handleChangeEndSeatsPreset}
      onMoveInsert={handleMoveInsert}
      onRemovePlayer={handleRemovePlayer}
      onAssignRolesMap={handleAssignRolesMap}
      onStartGame={handleStartGame}
      rectSideCounts={rectSideCounts}
      cardsEnabledCount={cardsEnabledCount}
    />
  )
}