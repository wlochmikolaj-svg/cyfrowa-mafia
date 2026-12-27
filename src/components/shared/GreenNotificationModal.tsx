import { BellRing, Check } from 'lucide-react'
import type { MgMessage } from '../../types/game'

interface GreenNotificationModalProps {
  message: MgMessage
  greenCardBgUrl: string
  redCardBgUrl?: string
  remainingCount?: number
  onMarkRead: () => void
}

export default function GreenNotificationModal({
  message,
  greenCardBgUrl,
  redCardBgUrl = '',
  remainingCount = 0,
  onMarkRead,
}: GreenNotificationModalProps) {
  const isRed = message.tone === 'red'
  const bgUrl = isRed ? redCardBgUrl : greenCardBgUrl
  const timeLabel = new Date(message.timestamp).toLocaleTimeString('pl-PL', {
    hour: '2-digit',
    minute: '2-digit',
  })

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        className={`relative max-w-sm w-full min-h-[380px] rounded-2xl border-2 overflow-hidden flex flex-col ${
          isRed
            ? 'border-red-500 shadow-[0_0_50px_rgba(239,68,68,0.4)] bg-gradient-to-b from-red-900 via-red-950 to-black'
            : 'border-felt-green-border shadow-[0_0_50px_rgba(34,197,94,0.3)] bg-gradient-to-b from-emerald-900 via-felt-green to-emerald-950'
        }`}
      >
        {bgUrl && (
          <img
            src={bgUrl}
            alt={isRed ? 'Czerwona karta MG' : 'Zielona karta MG'}
            className="absolute inset-0 w-full h-full object-cover opacity-45 pointer-events-none"
          />
        )}
        <div
          className={`absolute inset-0 pointer-events-none bg-gradient-to-b ${
            isRed
              ? 'from-red-950/60 via-red-950/45 to-black/85'
              : 'from-emerald-950/75 via-emerald-950/55 to-emerald-950/90'
          }`}
        />

        <div className="relative flex-1 p-6 flex flex-col items-center justify-between gap-5 text-center">
          <div
            className={`w-full flex items-center justify-between text-[11px] uppercase tracking-[0.18em] font-bold ${
              isRed ? 'text-red-200' : 'text-emerald-200'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <BellRing className="w-3.5 h-3.5" />
              Wiadomość od MG
            </span>
            <span className="font-mono opacity-85">{timeLabel}</span>
          </div>

          <div
            className={`w-full rounded-xl p-4 backdrop-blur-[2px] border ${
              isRed
                ? 'bg-black/50 border-red-400/50'
                : 'bg-black/45 border-emerald-400/40'
            }`}
          >
            <p className="text-base sm:text-lg font-semibold text-white whitespace-pre-wrap break-words leading-relaxed drop-shadow">
              {message.text}
            </p>
          </div>

          <div className="w-full space-y-2">
            {remainingCount > 0 && (
              <div
                className={`text-[11px] ${
                  isRed ? 'text-red-200/90' : 'text-emerald-200/90'
                }`}
              >
                W kolejce czeka jeszcze: {remainingCount}
              </div>
            )}
            <button
              type="button"
              onClick={onMarkRead}
              className={`w-full py-3 rounded-xl font-display font-bold tracking-wider text-sm inline-flex items-center justify-center gap-2 transition shadow-lg cursor-pointer ${
                isRed
                  ? 'bg-red-500 hover:bg-red-400 text-white'
                  : 'bg-emerald-500 hover:bg-emerald-400 text-noir-bg'
              }`}
            >
              <Check className="w-4 h-4 stroke-[3]" />
              Zaznacz jako odczytane
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}