import { Biohazard, MicOff, Scale, Shield, Skull, Sparkles } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { PlayerStatus } from '../../types/game'

interface PlayerStatusBadgesProps {
  status: PlayerStatus
  compact?: boolean
}

interface StatusItem {
  key: string
  label: string
  title: string
  icon: LucideIcon
  className: string
}

export default function PlayerStatusBadges({
  status,
  compact = false,
}: PlayerStatusBadgesProps) {
  const activeItems: StatusItem[] = []

  if (!status.alive) {
    activeItems.push({
      key: 'dead',
      label: 'Wyeliminowany',
      title: 'Nie bierzesz już udziału w żywej grze',
      icon: Skull,
      className: 'bg-red-950/90 border-red-500/80 text-red-200',
    })
  }
  if (status.muted) {
    activeItems.push({
      key: 'muted',
      label: 'Wyciszony',
      title: 'Nie możesz zabierać głosu',
      icon: MicOff,
      className: 'bg-orange-950/80 border-orange-500/70 text-orange-200',
    })
  }
  if (status.infected) {
    activeItems.push({
      key: 'infected',
      label: 'Zarażony',
      title: 'Jesteś pod wpływem zarażenia',
      icon: Biohazard,
      className: 'bg-lime-950/80 border-lime-500/70 text-lime-200',
    })
  }
  if (status.protectedByPatron) {
    activeItems.push({
      key: 'protected',
      label: 'Osłona Patrona',
      title: 'Chroni Cię osłona Patrona',
      icon: Shield,
      className: 'bg-sky-950/80 border-sky-400/70 text-sky-200',
    })
  }
  if (status.hypnotized) {
    activeItems.push({
      key: 'hypnotized',
      label: 'Zahipnotyzowany',
      title: 'Jesteś pod wpływem hipnozy',
      icon: Sparkles,
      className: 'bg-purple-950/80 border-purple-400/70 text-purple-200',
    })
  }
  if (status.doubleVote) {
    activeItems.push({
      key: 'doubleVote',
      label: 'Podwójny głos',
      title: 'Twój głos na głosowaniu liczy się podwójnie',
      icon: Scale,
      className: 'bg-amber-950/80 border-amber-400/80 text-amber-200',
    })
  }

  if (activeItems.length === 0) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-lg border border-emerald-800/50 bg-emerald-950/35 text-emerald-200/85 ${
          compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs'
        }`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
        Żywy — brak aktywnych efektów
      </span>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {activeItems.map((item) => {
        const Icon = item.icon
        return (
          <span
            key={item.key}
            title={item.title}
            className={`inline-flex items-center gap-1.5 rounded-lg border font-semibold ${
              compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs'
            } ${item.className}`}
          >
            <Icon className={compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
            <span>{item.label}</span>
          </span>
        )
      })}
    </div>
  )
}