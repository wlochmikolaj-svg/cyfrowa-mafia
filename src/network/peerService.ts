import Peer, { type DataConnection } from 'peerjs'
import type {
  CardDefinition,
  GameState,
  HostToPeerMsg,
  PatronWardView,
  PeerToHostMsg,
  Player,
  PlayerSnapshot,
  RevealedPlayerView,
  RoleDefinition,
} from '../types/game'

const ROOM_PREFIX = 'cyfrowa-mafia-'
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const TOKEN_STORAGE_KEY = 'mafia_player_token'
const NICK_STORAGE_KEY = 'mafia_last_nickname'

const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
}

export type HostNetStatus = 'idle' | 'connecting' | 'open' | 'error'
export type PlayerNetStatus = 'idle' | 'connecting' | 'connected' | 'disconnected' | 'error'

export function normalizeRoomCode(input: string): string {
  return input
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
}

export function generateRoomCode(length = 4): string {
  let result = ''
  for (let i = 0; i < length; i++) {
    result += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
  }
  return result
}

export function roomCodeToPeerId(code: string): string {
  return `${ROOM_PREFIX}${normalizeRoomCode(code)}`
}

export function getRoomFromUrl(): string {
  if (typeof window === 'undefined') return ''
  const raw = new URLSearchParams(window.location.search).get('room')
  return raw ? normalizeRoomCode(raw) : ''
}

export function buildJoinUrl(roomCode: string): string {
  const clean = normalizeRoomCode(roomCode)
  return `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(clean)}`
}

export function getOrCreatePlayerToken(): string {
  const existing = sessionStorage.getItem(TOKEN_STORAGE_KEY)
  if (existing) return existing
  const token = `plr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  sessionStorage.setItem(TOKEN_STORAGE_KEY, token)
  return token
}

export function getSavedNickname(): string {
  return localStorage.getItem(NICK_STORAGE_KEY) ?? ''
}

export function saveNickname(nickname: string): void {
  localStorage.setItem(NICK_STORAGE_KEY, nickname.trim())
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isPeerToHostMsg(data: unknown): data is PeerToHostMsg {
  if (!isRecord(data) || typeof data.type !== 'string') return false
  return (
    data.type === 'JOIN' ||
    data.type === 'PLAY_CARD' ||
    data.type === 'UPDATE_CARD_DRAFT' ||
    data.type === 'MARK_MESSAGE_READ'
  )
}

function isHostToPeerMsg(data: unknown): data is HostToPeerMsg {
  if (!isRecord(data) || typeof data.type !== 'string') return false
  return (
    data.type === 'STATE_UPDATE' ||
    data.type === 'NEW_NOTIFICATION' ||
    data.type === 'ERROR'
  )
}

function translatePeerError(errType: string, fallbackMessage: string): string {
  switch (errType) {
    case 'unavailable-id':
      return 'Ten kod pokoju jest już zajęty. Spróbuj wygenerować nowy.'
    case 'peer-unavailable':
      return 'Nie znaleziono pokoju o tym kodzie. Sprawdź kod lub czy Host ma otwarte okno gry.'
    case 'network':
      return 'Błąd połączenia sieciowego z serwerem sygnalizacyjnym.'
    case 'disconnected':
      return 'Utracono połączenie z serwerem sygnalizacyjnym.'
    case 'webrtc':
      return 'Nie udało się zestawić bezpośredniego połączenia P2P (WebRTC).'
    default:
      return fallbackMessage || 'Nieznany błąd połączenia P2P.'
  }
}

/**
 * Buduje przefiltrowany wycinek stanu wyłącznie dla konkretnego gracza.
 * Role innych graczy nigdy nie trafiają w sieć (poza listą Impostorów
 * dla samych Impostorów i Podwójnego agenta).
 */
export function buildPlayerSnapshot(
  gameState: GameState,
  targetPlayer: Player,
  roles: RoleDefinition[],
  cardCatalog: CardDefinition[],
): PlayerSnapshot {
  const roleMap = new Map<string, RoleDefinition>()
  for (const r of roles) roleMap.set(r.id, r)

  const myRole = targetPlayer.roleId ? roleMap.get(targetPlayer.roleId) ?? null : null
  const canSeeImpostors =
    myRole?.faction === 'impostor' || myRole?.triggersDoubleAgentRule === true

  const knownImpostorIds = canSeeImpostors
    ? gameState.players
        .filter((p) => {
          if (p.id === targetPlayer.id || !p.roleId) return false
          return roleMap.get(p.roleId)?.faction === 'impostor'
        })
        .map((p) => p.id)
    : []

  const canSeeInfected = myRole?.id === 'nosiciel'
  const knownInfectedIds = canSeeInfected
    ? gameState.players
        .filter((p) => p.id !== targetPlayer.id && p.status.infected)
        .map((p) => p.id)
    : []

  let knownPatronWard: PatronWardView | null = null
  if (myRole?.id === 'patron' && targetPlayer.patronTargetId) {
    const wardPlayer = gameState.players.find(
      (p) => p.id === targetPlayer.patronTargetId && p.id !== targetPlayer.id,
    )
    if (wardPlayer) {
      const wardRole = wardPlayer.roleId ? roleMap.get(wardPlayer.roleId) ?? null : null
      knownPatronWard = {
        id: wardPlayer.id,
        nickname: wardPlayer.nickname,
        seatIndex: wardPlayer.seatIndex,
        roleId: wardPlayer.roleId,
        roleName: wardRole?.name ?? null,
        faction: wardRole?.faction ?? null,
        roleDescription: wardRole?.description ?? null,
        alive: wardPlayer.status.alive,
        protectedByPatron: wardPlayer.status.protectedByPatron,
      }
    }
  }

  const isFinished = gameState.phase === 'finished'
  const revealedPlayers: RevealedPlayerView[] | undefined = isFinished
    ? gameState.players.map((p) => {
        const r = p.roleId ? roleMap.get(p.roleId) ?? null : null
        return {
          id: p.id,
          nickname: p.nickname,
          seatIndex: p.seatIndex,
          connected: p.connected,
          roleId: p.roleId,
          roleName: r?.name ?? null,
          faction: r?.faction ?? null,
          status: p.status,
          patronTargetId: p.patronTargetId ?? null,
          handCount: p.hand.length,
        }
      })
    : undefined

  return {
    phase: gameState.phase,
    round: gameState.round,
    tableType: gameState.tableType,
    seatCount: gameState.seatCount,
    mgAtTable: gameState.mgAtTable,
    rectEndSeats: gameState.rectEndSeats,
    rectSideCounts: gameState.rectSideCounts,
    myPlayerId: targetPlayer.id,
    mySeatIndex: targetPlayer.seatIndex,
    myRole,
    myHand: targetPlayer.hand,
    myPlayedCards: targetPlayer.playedCards,
    myStatus: {
      ...targetPlayer.status,
      infected: false,
    },
    myMessages: targetPlayer.messages,
    players: gameState.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      seatIndex: p.seatIndex,
      alive: p.status.alive,
      connected: p.connected,
      handCount: p.hand.length,
    })),
    knownImpostorIds,
    knownInfectedIds,
    knownPatronWard,
    summary: isFinished ? (gameState.summary ?? null) : null,
    revealedPlayers,
    cardCatalog,
    greenCardBgUrl: gameState.greenCardBgUrl,
    redCardBgUrl: gameState.redCardBgUrl,
  }
}

export interface HostPeerCallbacks {
  onReady: (roomCode: string) => void
  onStatusChange: (status: HostNetStatus, info?: string) => void
  onPlayerJoin: (token: string, nickname: string) => void
  onPlayerDisconnect: (token: string) => void
  onMessage: (token: string, msg: PeerToHostMsg) => void
}

export class HostPeerManager {
  private peer: Peer | null = null
  private connectionsByToken = new Map<string, DataConnection>()
  private tokenByConnId = new Map<string, string>()
  private callbacks: HostPeerCallbacks
  private roomCode = ''
  private disposed = false

  constructor(callbacks: HostPeerCallbacks) {
    this.callbacks = callbacks
  }

  public start(customCode?: string, attempt = 0): void {
    this.destroy()
    this.disposed = false

    const code = normalizeRoomCode(customCode || generateRoomCode())
    this.roomCode = code
    this.callbacks.onStatusChange('connecting', `Tworzenie pokoju ${code}...`)

    const peer = new Peer(roomCodeToPeerId(code), { config: ICE_CONFIG })
    this.peer = peer

    peer.on('open', () => {
      if (this.disposed) return
      this.callbacks.onStatusChange('open', `Pokój ${this.roomCode} jest aktywny.`)
      this.callbacks.onReady(this.roomCode)
    })

    peer.on('connection', (conn) => {
      if (this.disposed) {
        conn.close()
        return
      }
      this.attachConnection(conn)
    })

    peer.on('error', (err) => {
      if (this.disposed) return
      if (err.type === 'unavailable-id' && !customCode && attempt < 3) {
        this.start(undefined, attempt + 1)
        return
      }
      this.callbacks.onStatusChange('error', translatePeerError(err.type, err.message))
    })

    peer.on('disconnected', () => {
      if (this.disposed) return
      this.callbacks.onStatusChange(
        'connecting',
        'Sygnalizacja chwilowo przerwana — próba wznowienia...',
      )
      if (this.peer && !this.peer.destroyed) {
        this.peer.reconnect()
      }
    })
  }

  private attachConnection(conn: DataConnection): void {
    conn.on('data', (raw) => {
      if (this.disposed || !isPeerToHostMsg(raw)) return

      if (raw.type === 'JOIN') {
        const token = raw.token.trim()
        const nickname = raw.nickname.trim().slice(0, 24)
        if (!token || !nickname) {
          if (conn.open) {
            conn.send({
              type: 'ERROR',
              message: 'Podaj poprawny pseudonim (1–24 znaki).',
            } satisfies HostToPeerMsg)
          }
          return
        }

        // Jeśli gracz wraca (np. po F5), podmień stare połączenie bez wyzwalania offline
        const previous = this.connectionsByToken.get(token)
        if (previous && previous.connectionId !== conn.connectionId) {
          this.tokenByConnId.delete(previous.connectionId)
          try {
            previous.close()
          } catch {
            // ignoruj błąd zamykania starego gniazda
          }
        }

        this.connectionsByToken.set(token, conn)
        this.tokenByConnId.set(conn.connectionId, token)
        this.callbacks.onPlayerJoin(token, nickname)
        return
      }

      const token = this.tokenByConnId.get(conn.connectionId)
      if (token) {
        this.callbacks.onMessage(token, raw)
      }
    })

    conn.on('close', () => {
      if (this.disposed) return
      const token = this.tokenByConnId.get(conn.connectionId)
      if (!token) return
      this.tokenByConnId.delete(conn.connectionId)

      const current = this.connectionsByToken.get(token)
      if (current && current.connectionId === conn.connectionId) {
        this.connectionsByToken.delete(token)
        this.callbacks.onPlayerDisconnect(token)
      }
    })
  }

  public sendTo(token: string, msg: HostToPeerMsg): boolean {
    const conn = this.connectionsByToken.get(token)
    if (!conn || !conn.open) return false
    try {
      conn.send(msg)
      return true
    } catch {
      return false
    }
  }

  public getRoomCode(): string {
    return this.roomCode
  }

  public destroy(): void {
    this.disposed = true
    this.tokenByConnId.clear()
    for (const conn of this.connectionsByToken.values()) {
      try {
        conn.close()
      } catch {
        // ignoruj
      }
    }
    this.connectionsByToken.clear()
    if (this.peer) {
      try {
        this.peer.destroy()
      } catch {
        // ignoruj
      }
      this.peer = null
    }
  }
}

export interface PlayerPeerCallbacks {
  onStatusChange: (status: PlayerNetStatus, info?: string) => void
  onMessage: (msg: HostToPeerMsg) => void
}

export class PlayerPeerManager {
  private peer: Peer | null = null
  private conn: DataConnection | null = null
  private callbacks: PlayerPeerCallbacks
  private disposed = false

  constructor(callbacks: PlayerPeerCallbacks) {
    this.callbacks = callbacks
  }

  public connect(roomCode: string, token: string, nickname: string): void {
    this.destroy()
    this.disposed = false

    const cleanCode = normalizeRoomCode(roomCode)
    const cleanNick = nickname.trim().slice(0, 24)

    if (cleanCode.length < 3) {
      this.callbacks.onStatusChange('error', 'Kod pokoju jest za krótki.')
      return
    }
    if (!cleanNick) {
      this.callbacks.onStatusChange('error', 'Wpisz swój pseudonim.')
      return
    }

    this.callbacks.onStatusChange('connecting', `Łączenie z pokojem ${cleanCode}...`)

    const peer = new Peer({ config: ICE_CONFIG })
    this.peer = peer

    peer.on('open', () => {
      if (this.disposed) return
      const conn = peer.connect(roomCodeToPeerId(cleanCode), { reliable: true })
      this.conn = conn

      conn.on('open', () => {
        if (this.disposed) return
        this.callbacks.onStatusChange('connected', `Połączono z pokojem ${cleanCode}.`)
        conn.send({
          type: 'JOIN',
          token,
          nickname: cleanNick,
        } satisfies PeerToHostMsg)
      })

      conn.on('data', (raw) => {
        if (this.disposed || !isHostToPeerMsg(raw)) return
        this.callbacks.onMessage(raw)
      })

      conn.on('close', () => {
        if (this.disposed) return
        this.callbacks.onStatusChange(
          'disconnected',
          'Połączenie z hostem zostało zakończone.',
        )
      })

      conn.on('error', () => {
        if (this.disposed) return
        this.callbacks.onStatusChange('error', 'Błąd kanału danych z hostem.')
      })
    })

    peer.on('error', (err) => {
      if (this.disposed) return
      this.callbacks.onStatusChange('error', translatePeerError(err.type, err.message))
    })
  }

  public send(msg: PeerToHostMsg): boolean {
    if (!this.conn || !this.conn.open) return false
    try {
      this.conn.send(msg)
      return true
    } catch {
      return false
    }
  }

  public destroy(): void {
    this.disposed = true
    if (this.conn) {
      try {
        this.conn.close()
      } catch {
        // ignoruj
      }
      this.conn = null
    }
    if (this.peer) {
      try {
        this.peer.destroy()
      } catch {
        // ignoruj
      }
      this.peer = null
    }
  }
}