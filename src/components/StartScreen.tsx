import { useState } from 'react'
import { ArrowRight, Crown, Laptop, Smartphone, Users, Wrench } from 'lucide-react'
import type { DeviceType } from '../types/game'

interface StartScreenProps {
  onEnter: (mode: 'host' | 'player', device: DeviceType) => void
  onOpenDev: () => void
}

function detectDefaultDevice(): DeviceType {
  if (typeof window === 'undefined') return 'desktop'
  return window.innerWidth < 768 ? 'mobile' : 'desktop'
}

export default function StartScreen({ onEnter, onOpenDev }: StartScreenProps) {
  const [roleMode, setRoleMode] = useState<'host' | 'player'>('player')
  const [device, setDevice] = useState<DeviceType>(detectDefaultDevice)

  const handleSelectMode = (nextMode: 'host' | 'player') => {
    setRoleMode(nextMode)
    if (nextMode === 'host') {
      setDevice('desktop')
    }
  }

  return (
    <div className="min-h-screen bg-noir-bg text-parchment px-4 py-8 flex flex-col items-center justify-between">
      <div className="w-full max-w-2xl text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-noir-panel border border-noir-border text-[11px] uppercase tracking-[0.2em] text-muted-rose">
          Cyfrowy stół • P2P
        </div>
        <h1 className="mt-4 text-4xl sm:text-5xl font-bold tracking-[0.14em] text-crimson-500 drop-shadow">
          CYFROWA MAFIA
        </h1>
        <p className="mt-2 text-sm text-muted-rose">
          Wybierz, czy prowadzisz rozgrywkę jako Mistrz Gry, czy dołączasz jako gracz.
        </p>
      </div>

      <div className="w-full max-w-2xl bg-noir-surface/90 border border-noir-border rounded-2xl p-5 sm:p-7 shadow-2xl space-y-6 my-6">
        {/* Wybór roli: Host / Gracz */}
        <div>
          <p className="text-xs uppercase tracking-wider text-muted-rose mb-3">
            1. Kim jesteś w tej rozgrywce?
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleSelectMode('host')}
              className={`rounded-xl border p-5 text-left transition cursor-pointer flex items-start gap-4 ${
                roleMode === 'host'
                  ? 'bg-crimson-700/25 border-crimson-500 shadow-[0_0_25px_rgba(201,31,55,0.2)]'
                  : 'bg-noir-panel border-noir-border hover:border-crimson-700'
              }`}
            >
              <div
                className={`p-2.5 rounded-lg border ${
                  roleMode === 'host'
                    ? 'bg-crimson-600/25 border-crimson-500 text-crimson-glow'
                    : 'bg-noir-surface border-noir-border text-muted-rose'
                }`}
              >
                <Crown className="w-6 h-6" />
              </div>
              <div>
                <div className="font-display font-bold text-base">Host (Prowadzący)</div>
                <p className="text-xs text-muted-rose mt-1">
                  Zakładasz pokój, zarządzasz stołem, rolami, taliami i wysyłasz wiadomości.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleSelectMode('player')}
              className={`rounded-xl border p-5 text-left transition cursor-pointer flex items-start gap-4 ${
                roleMode === 'player'
                  ? 'bg-crimson-700/25 border-crimson-500 shadow-[0_0_25px_rgba(201,31,55,0.2)]'
                  : 'bg-noir-panel border-noir-border hover:border-crimson-700'
              }`}
            >
              <div
                className={`p-2.5 rounded-lg border ${
                  roleMode === 'player'
                    ? 'bg-crimson-600/25 border-crimson-500 text-crimson-glow'
                    : 'bg-noir-surface border-noir-border text-muted-rose'
                }`}
              >
                <Users className="w-6 h-6" />
              </div>
              <div>
                <div className="font-display font-bold text-base">Gracz</div>
                <p className="text-xs text-muted-rose mt-1">
                  Dołączasz kodem pokoju, przeglądasz rękę kart, stół i powiadomienia od MG.
                </p>
              </div>
            </button>
          </div>
        </div>

        {/* Wybór urządzenia */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-3">
            <p className="text-xs uppercase tracking-wider text-muted-rose">
              2. Z jakiego urządzenia korzystasz?
            </p>
            {roleMode === 'host' && (
              <span className="text-[11px] text-amber-300/90">
                Host wymaga laptopa lub tabletu
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={roleMode === 'host'}
              onClick={() => setDevice('mobile')}
              className={`rounded-xl border px-4 py-3.5 flex items-center justify-center gap-2.5 text-sm font-semibold transition ${
                roleMode === 'host'
                  ? 'bg-noir-panel/40 border-noir-border/50 text-muted-rose/40 cursor-not-allowed'
                  : device === 'mobile'
                    ? 'bg-crimson-700/25 border-crimson-500 text-parchment cursor-pointer'
                    : 'bg-noir-panel border-noir-border text-muted-rose hover:border-crimson-700 hover:text-parchment cursor-pointer'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              Telefon
            </button>

            <button
              type="button"
              onClick={() => setDevice('desktop')}
              className={`rounded-xl border px-4 py-3.5 flex items-center justify-center gap-2.5 text-sm font-semibold transition cursor-pointer ${
                device === 'desktop'
                  ? 'bg-crimson-700/25 border-crimson-500 text-parchment'
                  : 'bg-noir-panel border-noir-border text-muted-rose hover:border-crimson-700 hover:text-parchment'
              }`}
            >
              <Laptop className="w-4 h-4" />
              Laptop / Tablet
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onEnter(roleMode, roleMode === 'host' ? 'desktop' : device)}
          className="w-full py-3.5 rounded-xl bg-crimson-600 hover:bg-crimson-500 text-white font-display font-bold tracking-wider text-sm inline-flex items-center justify-center gap-2 transition shadow-lg cursor-pointer"
        >
          {roleMode === 'host' ? 'Przejdź jako Host (MG)' : 'Przejdź jako Gracz'}
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      <button
        type="button"
        onClick={onOpenDev}
        className="inline-flex items-center gap-2 px-4 py-2 text-xs text-muted-rose hover:text-parchment bg-noir-surface border border-noir-border hover:border-crimson-600 rounded-lg transition cursor-pointer"
      >
        <Wrench className="w-3.5 h-3.5" />
        Tryb deweloperski
      </button>
    </div>
  )
}