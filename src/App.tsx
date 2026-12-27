import { useState } from 'react'
import type { AppMode, DeviceType } from './types/game'
import DevEditor from './components/dev/DevEditor'
import StartScreen from './components/StartScreen'
import HostApp from './components/host/HostApp'
import PlayerApp from './components/player/PlayerApp'

function getInitialMode(): AppMode {
  const params = new URLSearchParams(window.location.search)
  if (params.get('mode') === 'dev') return 'dev'
  if (params.get('room')) return 'player'
  return 'start'
}

function getInitialDevice(): DeviceType {
  if (typeof window === 'undefined') return 'desktop'
  return window.innerWidth < 768 ? 'mobile' : 'desktop'
}

export default function App() {
  const [mode, setMode] = useState<AppMode>(getInitialMode)
  const [device, setDevice] = useState<DeviceType>(getInitialDevice)

  if (mode === 'dev') {
    return <DevEditor onBack={() => setMode('start')} />
  }

  if (mode === 'host') {
    return <HostApp onBackToStart={() => setMode('start')} />
  }

  if (mode === 'player') {
    return (
      <PlayerApp
        device={device}
        onChangeDevice={setDevice}
        onBackToStart={() => setMode('start')}
      />
    )
  }

  return (
    <StartScreen
      onEnter={(nextMode, nextDevice) => {
        setDevice(nextDevice)
        setMode(nextMode)
      }}
      onOpenDev={() => setMode('dev')}
    />
  )
}