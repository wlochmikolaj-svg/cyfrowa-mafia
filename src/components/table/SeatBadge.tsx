import {
  Biohazard,
  Brain,
  Crown,
  HeartHandshake,
  Layers,
  MicOff,
  Scale,
  Shield,
  Skull,
  WifiOff,
} from 'lucide-react'
import type { Faction, PlayerStatus } from '../../types/game'
import { FACTION_META } from './tableUtils'

interface SeatBadgeProps {
  seatIndex?: number
  nickname?: string
  occupied?: boolean
  isMg?: boolean
  viewMode: 'host' | 'player'
  isSelf?: boolean
  isSelected?: boolean
  isSwapSource?: boolean
  sourceLabel?: string
  isKnownImpostor?: boolean
  isKnownInfected?: boolean
  isPatron?: boolean
  isPatronWard?: boolean
  isPatronWardProtected?: boolean
  isCarrier?: boolean
  connected?: boolean
  alive?: boolean
  faction?: Faction
  roleName?: string
  handCount?: number
  status?: PlayerStatus
  compact?: boolean
  onClick?: () => void
}

export default function SeatBadge({
  seatIndex,
  nickname,
  occupied = true,
  isMg = false,
  viewMode,
  isSelf = false,
  isSelected = false,
  isSwapSource = false,
  sourceLabel = 'ZAMIEŃ',
  isKnownImpostor = false,
  isKnownInfected = false,
  isPatron = false,
  isPatronWard = false,
  isPatronWardProtected = false,
  isCarrier = false,
  connected = true,
  alive = true,
  faction,
  roleName,
  handCount = 0,
  status,
  compact = false,
  onClick,
}: SeatBadgeProps) {
  if (isMg) {
    return (
      <div
        className={`rounded-xl border border-crimson-500/80 bg-gradient-to-b from-crimson-700/45 to-noir-panel text-center shadow-lg flex flex-col items-center justify-center ${
          compact ? 'px-2.5 py-1.5 min-w-[72px]' : 'px-3.5 py-2 min-w-[104px]'
        }`}
      >
        <div className="inline-flex items-center gap-1 text-crimson-glow font-display font-bold text-[11px] tracking-wider">
          <Crown className="w-3.5 h-3.5" />
          MG
        </div>
        {!compact && <span className="text-[10px] text-muted-rose">Prowadzący</span>}
      </div>
    )
  }

  if (!occupied) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`rounded-xl border border-dashed border-noir-border bg-noir-surface/55 text-muted-rose/70 hover:border-crimson-600/80 hover:text-parchment transition flex flex-col items-center justify-center ${
          onClick ? 'cursor-pointer' : 'cursor-default'
        } ${compact ? 'px-2 py-1.5 w-[74px] min-h-[44px]' : 'px-3 py-2 w-[108px] min-h-[58px]'}`}
      >
        <span className="text-[10px] font-medium">
          Miejsce {(seatIndex ?? 0) + 1}
        </span>
        {!compact && <span className="text-[9px] opacity-70">Wolne</span>}
      </button>
    )
  }

  const factionMeta = faction ? FACTION_META[faction] : null
  const showHostDetails = viewMode === 'host'

  let surfaceClass = 'bg-noir-panel/95'
  let borderClass = 'border-noir-border hover:border-crimson-600'
  if (isSwapSource) {
    borderClass = 'border-amber-400 ring-2 ring-amber-400/70'
  } else if (isSelected) {
    borderClass = 'border-crimson-glow ring-2 ring-crimson-500/60'
  } else if (isSelf) {
    borderClass =
      'border-2 border-amber-300 ring-2 ring-amber-400/65 shadow-[0_0_24px_rgba(251,191,36,0.45)] z-20'
    surfaceClass = 'bg-gradient-to-b from-amber-900/60 via-noir-panel to-noir-panel'
  } else if (isKnownImpostor) {
    borderClass = 'border-red-500 ring-1 ring-red-500/50'
  } else if (isKnownInfected) {
    borderClass = 'border-lime-500 ring-1 ring-lime-500/50'
  } else if (isPatronWard && !showHostDetails) {
    borderClass = 'border-sky-400 ring-1 ring-sky-400/50'
  } else if (showHostDetails && factionMeta) {
    borderClass = factionMeta.borderClass
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative rounded-xl border ${surfaceClass} backdrop-blur-sm text-left transition shadow-lg ${borderClass} ${
        alive ? '' : isSelf ? 'opacity-80' : 'opacity-55 grayscale-[0.45]'
      } ${onClick ? 'cursor-pointer' : 'cursor-default'} ${
        compact
          ? isSelf
            ? 'px-2.5 py-2 w-[96px]'
            : 'px-2 py-1.5 w-[80px]'
          : isSelf
            ? 'px-3.5 py-2.5 w-[144px]'
            : 'px-2.5 py-2 w-[124px]'
      }`}
    >
      {/* Górne pigułki (TY / IMP / ZAR / NOS / PAT / POD / PRZENIEŚ) */}
      {(isSelf ||
        isKnownImpostor ||
        isKnownInfected ||
        isPatron ||
        isPatronWard ||
        isCarrier ||
        isSwapSource) && (
        <div
          className={`absolute right-1.5 flex flex-wrap justify-end max-w-[calc(100%-6px)] items-center gap-1 ${
            isSelf ? '-top-2.5' : '-top-2'
          }`}
        >
          {isSwapSource && (
            <span className="px-1.5 py-0.2 rounded bg-amber-500 text-[9px] font-bold text-noir-bg leading-tight shadow">
              {sourceLabel}
            </span>
          )}
          {isCarrier && (
            <span
              title="Nosiciel"
              className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded bg-lime-700 text-[9px] font-bold text-lime-50 leading-tight shadow"
            >
              <Biohazard className="w-2.5 h-2.5" />
              {!compact && <span>NOS</span>}
            </span>
          )}
          {isKnownInfected && (
            <span
              title="Zarażony"
              className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded bg-lime-500 text-[9px] font-bold text-noir-bg leading-tight shadow"
            >
              <Biohazard className="w-2.5 h-2.5" />
              {!compact && <span>ZAR</span>}
            </span>
          )}
          {isPatron && (
            <span
              title="Patron"
              className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded bg-amber-500/90 text-[9px] font-bold text-noir-bg leading-tight shadow"
            >
              <HeartHandshake className="w-2.5 h-2.5" />
              {!compact && <span>PAT</span>}
            </span>
          )}
          {isPatronWard && (
            <span
              title="Podopieczny Patrona"
              className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded bg-sky-500 text-[9px] font-bold text-noir-bg leading-tight shadow"
            >
              <HeartHandshake className="w-2.5 h-2.5" />
              {!compact && <span>POD</span>}
            </span>
          )}
          {isKnownImpostor && (
            <span className="px-1.5 py-0.2 rounded bg-red-600 text-[9px] font-bold text-white leading-tight shadow">
              IMP
            </span>
          )}
          {isSelf && (
            <span className="px-2 py-0.5 rounded-md bg-amber-300 text-[10px] font-extrabold tracking-wide text-noir-bg leading-tight shadow-md">
              TY
            </span>
          )}
        </div>
      )}

      {/* Główna linia: znacznik frakcji/życia + pseudonim */}
      <div className="flex items-center gap-1.5">
        {!alive ? (
          <Skull className={`${isSelf ? 'w-4 h-4' : 'w-3.5 h-3.5'} text-red-400 shrink-0`} />
        ) : showHostDetails && factionMeta ? (
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${factionMeta.dotClass}`}
            title={factionMeta.label}
          />
        ) : (
          <span
            className={`${isSelf ? 'w-2.5 h-2.5' : 'w-2 h-2'} rounded-full shrink-0 ${
              isSelf
                ? 'bg-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.9)]'
                : isKnownImpostor
                  ? 'bg-red-500'
                  : isKnownInfected
                    ? 'bg-lime-400'
                    : isPatronWard
                      ? 'bg-sky-400'
                      : 'bg-emerald-400/80'
            }`}
          />
        )}
        <span
          className={`truncate ${
            isSelf
              ? compact
                ? 'text-xs font-bold'
                : 'text-sm font-bold'
              : compact
                ? 'text-[11px] font-semibold'
                : 'text-xs font-semibold'
          } ${
            alive
              ? isSelf
                ? 'text-amber-50'
                : 'text-parchment'
              : 'line-through text-muted-rose'
          }`}
        >
          {nickname || `Gracz ${(seatIndex ?? 0) + 1}`}
        </span>
        {!showHostDetails && !compact && (
          <span
            className="ml-auto inline-flex items-center gap-0.5 shrink-0 text-[10px] text-parchment/85"
            title={`Karty na ręce: ${handCount}`}
          >
            <Layers className="w-2.5 h-2.5 text-muted-rose" />
            {handCount}
          </span>
        )}
      </div>

      {/* Dodatkowe informacje wyłącznie w widoku MG */}
      {showHostDetails && (
        <>
          <div className="mt-1 flex items-center justify-between gap-1 text-[10px] text-muted-rose">
            <span className={`truncate ${factionMeta ? factionMeta.textClass : ''}`}>
              {roleName || 'Brak roli'}
            </span>
            <span className="inline-flex items-center gap-0.5 shrink-0 text-parchment/85">
              <Layers className="w-2.5 h-2.5" />
              {handCount}
            </span>
          </div>

          {status && (
            <div className="mt-1 flex flex-wrap items-center gap-1">
              {status.muted && (
                <span title="Wyciszony" className="text-orange-300">
                  <MicOff className="w-3 h-3" />
                </span>
              )}
              {status.infected && (
                <span title="Zarażony" className="text-lime-400">
                  <Biohazard className="w-3 h-3" />
                </span>
              )}
              {status.protectedByPatron && (
                <span title="Osłona Patrona" className="text-sky-300">
                  <Shield className="w-3 h-3" />
                </span>
              )}
              {status.hypnotized && (
                <span title="Zahipnotyzowany" className="text-purple-300">
                  <Brain className="w-3 h-3" />
                </span>
              )}
              {status.doubleVote && (
                <span title="Podwójny głos" className="text-amber-300">
                  <Scale className="w-3 h-3" />
                </span>
              )}
              {!connected && (
                <span title="Rozłączony" className="text-red-400 ml-auto">
                  <WifiOff className="w-3 h-3" />
                </span>
              )}
            </div>
          )}
        </>
      )}

      {/* Ikona osłony Patrona widoczna wyłącznie dla Patrona na jego podopiecznym */}
      {!showHostDetails && isPatronWard && isPatronWardProtected && (
        <div className="mt-1 flex items-center gap-1 text-[10px] text-sky-300 font-semibold">
          <Shield className="w-3 h-3 shrink-0" />
          {!compact && <span>Osłona aktywna</span>}
        </div>
      )}

      {/* Liczba kart (wersja kompaktowa) i status rozłączenia dla gracza */}
      {!showHostDetails && (compact || !connected) && (
        <div className="mt-0.5 flex items-center justify-between gap-1 text-[9px]">
          {!connected ? (
            <span className="inline-flex items-center gap-1 text-red-300">
              <WifiOff className="w-2.5 h-2.5" />
              offline
            </span>
          ) : (
            <span />
          )}
          {compact && (
            <span
              className="inline-flex items-center gap-0.5 text-parchment/85"
              title={`Karty na ręce: ${handCount}`}
            >
              <Layers className="w-2.5 h-2.5 text-muted-rose" />
              {handCount}
            </span>
          )}
        </div>
      )}
    </button>
  )
}