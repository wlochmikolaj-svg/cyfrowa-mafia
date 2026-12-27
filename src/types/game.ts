export type AppMode = 'start' | 'host' | 'player' | 'dev'
export type DeviceType = 'mobile' | 'desktop'

export type Faction = 'impostor' | 'crewmate' | 'neutral'
export type TableType = 'round' | 'rectangular'
export type RectSide = 'top' | 'right' | 'bottom' | 'left'
export type RectSideCounts = Record<RectSide, number>
export type GamePhase = 'setup' | 'playing' | 'finished'

export type CardCategory =
  | 'impostor'
  | 'crewmate'
  | 'neutral'
  | 'common'
  | 'green'
  | 'red'
  | 'token'

export type DeckCategory = Exclude<CardCategory, 'token'>

export type CardFieldType = 'text' | 'checkbox' | 'select'

export interface CardField {
  id: string
  type: CardFieldType
  label: string
  /** Pozycja i rozmiar w procentach (0–100) względem obrazka karty */
  xPct: number
  yPct: number
  wPct: number
  hPct: number
  placeholder?: string
  options?: string[]
}

export interface CardDefinition {
  id: string
  name: string
  category: CardCategory
  imageUrl: string
  copies: number
  enabled: boolean
  /** Siła / kolejność rozpatrywania (1–5), opcjonalna */
  power?: number
  /** Ikona 🤫 — efekt ukryty */
  isSecret?: boolean
  /** Karta jednorazowa */
  isOneTime?: boolean
  description?: string
  fields: CardField[]
}

export interface CardsDatabase {
  greenCardBgUrl: string
  redCardBgUrl: string
  cards: CardDefinition[]
}

export interface CardInstance {
  instanceId: string
  cardId: string
  values: Record<string, string | boolean>
  submitted?: boolean
}

export interface RoleDefinition {
  id: string
  name: string
  faction: Faction
  description: string
  isKillerNeutral?: boolean
  triggersDoubleAgentRule?: boolean
}

export interface PlayerStatus {
  alive: boolean
  muted: boolean
  infected: boolean
  protectedByPatron: boolean
  hypnotized: boolean
  doubleVote: boolean
}

export interface MgMessage {
  id: string
  text: string
  timestamp: number
  read: boolean
  tone?: 'green' | 'red'
}

export type WinnerKind = 'impostor' | 'crewmate' | 'neutral_role' | 'player' | 'custom'

export interface WinnerEntity {
  id: string
  kind: WinnerKind
  label: string
  roleId?: string
  playerId?: string
}

export interface GameSummary {
  winners: WinnerEntity[]
  customHeadline?: string
  dayCount: number
  endedAt: number
}

export interface PatronWardView {
  id: string
  nickname: string
  seatIndex: number
  roleId: string | null
  roleName: string | null
  faction: Faction | null
  roleDescription: string | null
  alive: boolean
  protectedByPatron: boolean
}

export interface RevealedPlayerView {
  id: string
  nickname: string
  seatIndex: number
  connected: boolean
  roleId: string | null
  roleName: string | null
  faction: Faction | null
  status: PlayerStatus
  patronTargetId: string | null
  handCount: number
}

export interface Player {
  id: string
  token: string
  nickname: string
  seatIndex: number
  roleId: string | null
  connected: boolean
  hand: CardInstance[]
  playedCards: CardInstance[]
  status: PlayerStatus
  messages: MgMessage[]
  patronTargetId?: string | null
}

export type PileMap = Record<DeckCategory, CardInstance[]>

export interface GameState {
  phase: GamePhase
  round: number
  tableType: TableType
  seatCount: number
  mgAtTable: boolean
  /** Liczba osób na krótkich bokach stołu prostokątnego (0–1 przy MG, 0–2 bez MG) */
  rectEndSeats: number
  /** Niestandardowa liczba miejsc na każdej krawędzi stołu prostokątnego */
  rectSideCounts?: RectSideCounts
  players: Player[]
  deck: PileMap
  discard: PileMap
  aside: CardInstance[]
  greenCardBgUrl: string
  redCardBgUrl: string
  summary?: GameSummary | null
}

/** Publiczne dane gracza widoczne dla innych na stole */
export interface PublicPlayerView {
  id: string
  nickname: string
  seatIndex: number
  alive: boolean
  connected: boolean
  handCount: number
}

/** Przefiltrowany stan wysyłany przez Hosta do konkretnego gracza */
export interface PlayerSnapshot {
  phase: GamePhase
  round: number
  tableType: TableType
  seatCount: number
  mgAtTable: boolean
  rectEndSeats: number
  rectSideCounts?: RectSideCounts
  myPlayerId: string
  mySeatIndex: number
  myRole: RoleDefinition | null
  myHand: CardInstance[]
  myPlayedCards: CardInstance[]
  myStatus: PlayerStatus
  myMessages: MgMessage[]
  players: PublicPlayerView[]
  knownImpostorIds: string[]
  knownInfectedIds: string[]
  knownPatronWard?: PatronWardView | null
  summary?: GameSummary | null
  revealedPlayers?: RevealedPlayerView[]
  cardCatalog: CardDefinition[]
  greenCardBgUrl: string
  redCardBgUrl: string
}

export type PeerToHostMsg =
  | { type: 'JOIN'; token: string; nickname: string }
  | { type: 'PLAY_CARD'; instanceId: string; values: Record<string, string | boolean> }
  | { type: 'UPDATE_CARD_DRAFT'; instanceId: string; values: Record<string, string | boolean> }
  | { type: 'MARK_MESSAGE_READ'; messageId: string }

export type HostToPeerMsg =
  | { type: 'STATE_UPDATE'; snapshot: PlayerSnapshot }
  | { type: 'NEW_NOTIFICATION'; message: MgMessage; greenCardBgUrl: string }
  | { type: 'ERROR'; message: string }