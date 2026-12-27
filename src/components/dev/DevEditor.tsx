import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CheckSquare,
  Copy,
  Download,
  Eye,
  EyeOff,
  ImagePlus,
  List,
  Loader2,
  MousePointer2,
  Plus,
  Save,
  Search,
  Trash2,
  Type,
  Upload,
} from 'lucide-react'
import type {
  CardCategory,
  CardDefinition,
  CardField,
  CardFieldType,
  CardsDatabase,
} from '../../types/game'
import { CARD_CATEGORIES, CATEGORY_LIST } from '../../data/cardCategories'

interface DevEditorProps {
  onBack: () => void
}

type EditorTool = 'cursor' | CardFieldType
type SaveStatus = 'loading' | 'idle' | 'saving' | 'saved' | 'offline' | 'error'

interface DrawRect {
  startX: number
  startY: number
  curX: number
  curY: number
}

interface DragState {
  fieldId: string
  startX: number
  startY: number
  origX: number
  origY: number
  wPct: number
  hPct: number
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val))
}

function round1(val: number): number {
  return Math.round(val * 10) / 10
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Nie udało się odczytać pliku.'))
    reader.readAsDataURL(file)
  })
}

export default function DevEditor({ onBack }: DevEditorProps) {
  const [db, setDb] = useState<CardsDatabase>({
    greenCardBgUrl: '',
    redCardBgUrl: '',
    cards: [],
  })
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null)
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null)
  const [tool, setTool] = useState<EditorTool>('cursor')

  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<CardCategory | 'all'>('all')

  const [devServerOnline, setDevServerOnline] = useState(false)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('loading')
  const [statusMessage, setStatusMessage] = useState<string>('')
  const [uploading, setUploading] = useState(false)

  const [drawRect, setDrawRect] = useState<DrawRect | null>(null)
  const [dragState, setDragState] = useState<DragState | null>(null)
  const [optionsText, setOptionsText] = useState('')

  const hasLoadedRef = useRef(false)
  const isDirtyRef = useRef(false)
  const canvasRef = useRef<HTMLDivElement | null>(null)
  const cardImgInputRef = useRef<HTMLInputElement | null>(null)
  const greenImgInputRef = useRef<HTMLInputElement | null>(null)
  const redImgInputRef = useRef<HTMLInputElement | null>(null)
  const importJsonInputRef = useRef<HTMLInputElement | null>(null)

  const selectedCard = useMemo(
    () => db.cards.find((c) => c.id === selectedCardId) ?? null,
    [db.cards, selectedCardId],
  )

  const selectedField = useMemo(
    () => selectedCard?.fields.find((f) => f.id === selectedFieldId) ?? null,
    [selectedCard, selectedFieldId],
  )

  useEffect(() => {
    setOptionsText((selectedField?.options ?? []).join(', '))
  }, [selectedFieldId, selectedCardId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Wczytywanie bazy przy starcie
  useEffect(() => {
    let cancelled = false

    async function loadInitial() {
      try {
        const res = await fetch('/__dev/read-cards', { cache: 'no-store' })
        if (!res.ok) throw new Error('Brak lokalnego endpointu')
        const data = (await res.json()) as Partial<CardsDatabase>
        if (cancelled) return

        const normalized: CardsDatabase = {
          greenCardBgUrl: typeof data.greenCardBgUrl === 'string' ? data.greenCardBgUrl : '',
          redCardBgUrl: typeof data.redCardBgUrl === 'string' ? data.redCardBgUrl : '',
          cards: Array.isArray(data.cards) ? data.cards : [],
        }
        setDb(normalized)
        setSelectedCardId(normalized.cards[0]?.id ?? null)
        setDevServerOnline(true)
        setSaveStatus('idle')
        hasLoadedRef.current = true
      } catch {
        // Fallback: tryb tylko do odczytu na statycznym hostingu
        try {
          const fallback = await fetch(`/cards/cards.json?t=${Date.now()}`)
          if (fallback.ok) {
            const data = (await fallback.json()) as Partial<CardsDatabase>
            if (!cancelled) {
              const normalized: CardsDatabase = {
                greenCardBgUrl: typeof data.greenCardBgUrl === 'string' ? data.greenCardBgUrl : '',
                redCardBgUrl: typeof data.redCardBgUrl === 'string' ? data.redCardBgUrl : '',
                cards: Array.isArray(data.cards) ? data.cards : [],
              }
              setDb(normalized)
              setSelectedCardId(normalized.cards[0]?.id ?? null)
            }
          }
        } catch {
          // brak pliku cards.json
        }
        if (!cancelled) {
          setDevServerOnline(false)
          setSaveStatus('offline')
          setStatusMessage('Zapis na dysk wymaga uruchomienia przez URUCHOM_DEV.bat')
          hasLoadedRef.current = true
        }
      }
    }

    loadInitial()
    return () => {
      cancelled = true
    }
  }, [])

  const saveDatabase = async (dataToSave: CardsDatabase) => {
    if (!devServerOnline) {
      setSaveStatus('offline')
      return
    }
    setSaveStatus('saving')
    try {
      const res = await fetch('/__dev/save-cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dataToSave),
      })
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(errData.error || 'Błąd zapisu')
      }
      isDirtyRef.current = false
      setSaveStatus('saved')
      setStatusMessage('')
    } catch (err) {
      setSaveStatus('error')
      setStatusMessage(err instanceof Error ? err.message : 'Błąd zapisu bazy kart.')
    }
  }

  // Automatyczny zapis po każdej edycji (debounce 500 ms)
  useEffect(() => {
    if (!hasLoadedRef.current || !isDirtyRef.current || !devServerOnline) return
    const timer = window.setTimeout(() => {
      void saveDatabase(db)
    }, 500)
    return () => window.clearTimeout(timer)
  }, [db, devServerOnline]) // eslint-disable-line react-hooks/exhaustive-deps

  const updateDb = (updater: (prev: CardsDatabase) => CardsDatabase) => {
    isDirtyRef.current = true
    setDb(updater)
  }

  const updateSelectedCard = (patch: Partial<CardDefinition>) => {
    if (!selectedCardId) return
    updateDb((prev) => ({
      ...prev,
      cards: prev.cards.map((c) => (c.id === selectedCardId ? { ...c, ...patch } : c)),
    }))
  }

  const updateSelectedField = (patch: Partial<CardField>) => {
    if (!selectedCardId || !selectedFieldId) return
    updateDb((prev) => ({
      ...prev,
      cards: prev.cards.map((c) =>
        c.id === selectedCardId
          ? {
              ...c,
              fields: c.fields.map((f) => (f.id === selectedFieldId ? { ...f, ...patch } : f)),
            }
          : c,
      ),
    }))
  }

  const handleAddCard = () => {
    const newCard: CardDefinition = {
      id: makeId('card'),
      name: `Nowa karta ${db.cards.length + 1}`,
      category: categoryFilter === 'all' ? 'common' : categoryFilter,
      imageUrl: '',
      copies: 1,
      enabled: true,
      isSecret: false,
      isOneTime: false,
      description: '',
      fields: [],
    }
    updateDb((prev) => ({ ...prev, cards: [newCard, ...prev.cards] }))
    setSelectedCardId(newCard.id)
    setSelectedFieldId(null)
    setTool('cursor')
  }

  const handleDuplicateCard = () => {
    if (!selectedCard) return
    const copy: CardDefinition = {
      ...selectedCard,
      id: makeId('card'),
      name: `${selectedCard.name} (kopia)`,
      fields: selectedCard.fields.map((f) => ({ ...f, id: makeId('fld') })),
    }
    updateDb((prev) => ({ ...prev, cards: [copy, ...prev.cards] }))
    setSelectedCardId(copy.id)
    setSelectedFieldId(null)
  }

  const handleDeleteCard = () => {
    if (!selectedCard) return
    if (!window.confirm(`Usunąć kartę „${selectedCard.name}”?`)) return
    updateDb((prev) => {
      const nextCards = prev.cards.filter((c) => c.id !== selectedCard.id)
      setSelectedCardId(nextCards[0]?.id ?? null)
      return { ...prev, cards: nextCards }
    })
    setSelectedFieldId(null)
  }

  const handleDeleteField = () => {
    if (!selectedCard || !selectedFieldId) return
    updateSelectedCard({
      fields: selectedCard.fields.filter((f) => f.id !== selectedFieldId),
    })
    setSelectedFieldId(null)
  }

  const uploadImageFile = async (file: File): Promise<string> => {
    const dataUrl = await readFileAsDataUrl(file)
    if (!devServerOnline) {
      return dataUrl
    }
    const res = await fetch('/__dev/upload-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: file.name, dataUrl }),
    })
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string }
      throw new Error(errData.error || 'Błąd wgrywania grafiki.')
    }
    const json = (await res.json()) as { url: string }
    return json.url
  }

  const handleCardImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !selectedCard) return
    setUploading(true)
    setStatusMessage('')
    try {
      const url = await uploadImageFile(file)
      updateSelectedCard({ imageUrl: url })
    } catch (err) {
      setSaveStatus('error')
      setStatusMessage(err instanceof Error ? err.message : 'Nie udało się wgrać grafiki.')
    } finally {
      setUploading(false)
    }
  }

  const handleGreenBgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploading(true)
    setStatusMessage('')
    try {
      const url = await uploadImageFile(file)
      updateDb((prev) => ({ ...prev, greenCardBgUrl: url }))
    } catch (err) {
      setSaveStatus('error')
      setStatusMessage(err instanceof Error ? err.message : 'Nie udało się wgrać tła zielonej karty.')
    } finally {
      setUploading(false)
    }
  }

  const handleRedBgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploading(true)
    setStatusMessage('')
    try {
      const url = await uploadImageFile(file)
      updateDb((prev) => ({ ...prev, redCardBgUrl: url }))
    } catch (err) {
      setSaveStatus('error')
      setStatusMessage(err instanceof Error ? err.message : 'Nie udało się wgrać tła czerwonej karty.')
    } finally {
      setUploading(false)
    }
  }

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'cards.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const parsed = JSON.parse(text) as Partial<CardsDatabase>
      if (!Array.isArray(parsed.cards)) {
        throw new Error('Plik JSON nie zawiera poprawnej listy „cards”.')
      }
      const nextDb: CardsDatabase = {
        greenCardBgUrl: typeof parsed.greenCardBgUrl === 'string' ? parsed.greenCardBgUrl : '',
        redCardBgUrl: typeof parsed.redCardBgUrl === 'string' ? parsed.redCardBgUrl : '',
        cards: parsed.cards,
      }
      updateDb(() => nextDb)
      setSelectedCardId(nextDb.cards[0]?.id ?? null)
      setSelectedFieldId(null)
    } catch (err) {
      setSaveStatus('error')
      setStatusMessage(err instanceof Error ? err.message : 'Błąd importu JSON.')
    }
  }

  // Obsługa myszy / dotyku na obrazku karty (rysowanie i przeciąganie pól)
  const getRelativePct = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 }
    return {
      x: clamp(((clientX - rect.left) / rect.width) * 100, 0, 100),
      y: clamp(((clientY - rect.top) / rect.height) * 100, 0, 100),
    }
  }

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!selectedCard?.imageUrl) return
    if (tool === 'cursor') {
      setSelectedFieldId(null)
      return
    }
    const pt = getRelativePct(e.clientX, e.clientY)
    setDrawRect({ startX: pt.x, startY: pt.y, curX: pt.x, curY: pt.y })
    canvasRef.current?.setPointerCapture(e.pointerId)
  }

  const handleFieldPointerDown = (e: React.PointerEvent<HTMLButtonElement>, field: CardField) => {
    e.stopPropagation()
    setSelectedFieldId(field.id)
    setTool('cursor')
    const pt = getRelativePct(e.clientX, e.clientY)
    setDragState({
      fieldId: field.id,
      startX: pt.x,
      startY: pt.y,
      origX: field.xPct,
      origY: field.yPct,
      wPct: field.wPct,
      hPct: field.hPct,
    })
    canvasRef.current?.setPointerCapture(e.pointerId)
  }

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (drawRect) {
      const pt = getRelativePct(e.clientX, e.clientY)
      setDrawRect((prev) => (prev ? { ...prev, curX: pt.x, curY: pt.y } : null))
      return
    }
    if (dragState && selectedCard) {
      const pt = getRelativePct(e.clientX, e.clientY)
      const nextX = round1(clamp(dragState.origX + (pt.x - dragState.startX), 0, 100 - dragState.wPct))
      const nextY = round1(clamp(dragState.origY + (pt.y - dragState.startY), 0, 100 - dragState.hPct))
      updateDb((prev) => ({
        ...prev,
        cards: prev.cards.map((c) =>
          c.id === selectedCard.id
            ? {
                ...c,
                fields: c.fields.map((f) =>
                  f.id === dragState.fieldId ? { ...f, xPct: nextX, yPct: nextY } : f,
                ),
              }
            : c,
        ),
      }))
    }
  }

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (canvasRef.current?.hasPointerCapture(e.pointerId)) {
      canvasRef.current.releasePointerCapture(e.pointerId)
    }

    if (dragState) {
      setDragState(null)
      return
    }

    if (drawRect && selectedCard && tool !== 'cursor') {
      const xPct = round1(Math.min(drawRect.startX, drawRect.curX))
      const yPct = round1(Math.min(drawRect.startY, drawRect.curY))
      const wPct = round1(Math.abs(drawRect.curX - drawRect.startX))
      const hPct = round1(Math.abs(drawRect.curY - drawRect.startY))
      setDrawRect(null)

      if (wPct >= 2 && hPct >= 2) {
        const defaultLabel =
          tool === 'text'
            ? 'Pole tekstowe'
            : tool === 'checkbox'
              ? 'Opcja'
              : 'Wybór z listy'
        const newField: CardField = {
          id: makeId('fld'),
          type: tool,
          label: defaultLabel,
          xPct,
          yPct,
          wPct,
          hPct,
          ...(tool === 'text' ? { placeholder: 'Wpisz...' } : {}),
          ...(tool === 'select' ? { options: ['Opcja 1', 'Opcja 2'] } : {}),
        }
        updateSelectedCard({ fields: [...selectedCard.fields, newField] })
        setSelectedFieldId(newField.id)
        setTool('cursor')
      }
    }
  }

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase()
    return db.cards.filter((c) => {
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false
      if (q && !c.name.toLowerCase().includes(q)) return false
      return true
    })
  }, [db.cards, search, categoryFilter])

  const poolSummary = useMemo(() => {
    const counts: Record<CardCategory, number> = {
      impostor: 0,
      crewmate: 0,
      neutral: 0,
      common: 0,
      green: 0,
      red: 0,
      token: 0,
    }
    let totalEnabled = 0
    for (const c of db.cards) {
      if (c.enabled) {
        const qty = Math.max(0, Number(c.copies) || 0)
        counts[c.category] += qty
        totalEnabled += qty
      }
    }
    return { counts, totalEnabled }
  }, [db.cards])

  const fieldStyle = (type: CardFieldType, isSelected: boolean) => {
    if (isSelected) return 'border-2 border-crimson-glow bg-crimson-600/35 text-white'
    if (type === 'text') return 'border border-dashed border-sky-300 bg-sky-500/20 text-sky-100'
    if (type === 'checkbox') return 'border border-dashed border-emerald-300 bg-emerald-500/25 text-emerald-100'
    return 'border border-dashed border-amber-300 bg-amber-500/25 text-amber-100'
  }

  return (
    <div className="min-h-screen bg-noir-bg text-parchment flex flex-col">
      {/* Górny pasek */}
      <header className="border-b border-noir-border bg-noir-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-noir-panel border border-noir-border hover:border-crimson-500 text-sm transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Wróć
          </button>
          <div>
            <h1 className="text-lg font-bold tracking-wide text-parchment">
              Tryb Deweloperski — Edytor kart
            </h1>
            <p className="text-xs text-muted-rose">
              Grafiki trafiają do <code className="text-parchment/90">public/cards/img/</code>, baza do{' '}
              <code className="text-parchment/90">public/cards/cards.json</code>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Status zapisu */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-noir-panel border border-noir-border">
            {saveStatus === 'loading' && (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-rose" />
                <span>Wczytywanie...</span>
              </>
            )}
            {saveStatus === 'saving' && (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                <span>Zapisywanie...</span>
              </>
            )}
            {saveStatus === 'saved' && (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-200">Zapisano na dysku</span>
              </>
            )}
            {saveStatus === 'idle' && (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500/80" />
                <span className="text-muted-rose">Auto-zapis aktywny</span>
              </>
            )}
            {saveStatus === 'offline' && (
              <>
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-amber-200">Tryb bez zapisu na dysk</span>
              </>
            )}
            {saveStatus === 'error' && (
              <>
                <AlertTriangle className="w-3.5 h-3.5 text-crimson-glow" />
                <span className="text-red-200">Błąd zapisu</span>
              </>
            )}
          </div>

          <input
            ref={importJsonInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJson}
            className="hidden"
          />
          <button
            onClick={() => importJsonInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-noir-panel border border-noir-border hover:border-crimson-500 text-xs transition cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Import
          </button>
          <button
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-noir-panel border border-noir-border hover:border-crimson-500 text-xs transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Eksport
          </button>
          <button
            onClick={() => void saveDatabase(db)}
            disabled={!devServerOnline || saveStatus === 'saving'}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-crimson-600 hover:bg-crimson-500 disabled:opacity-40 text-xs font-semibold text-white transition cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Zapisz teraz
          </button>
        </div>
      </header>

      {statusMessage && (
        <div className="px-4 py-2 bg-red-950/70 border-b border-crimson-700 text-xs text-red-100 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-crimson-glow" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Główny układ 3-kolumnowy */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-[295px_minmax(0,1fr)_320px] min-h-0">
        {/* LEWA KOLUMNA: lista kart i pula */}
        <aside className="border-b lg:border-b-0 lg:border-r border-noir-border bg-noir-surface p-3 flex flex-col gap-3 lg:max-h-[calc(100vh-69px)] overflow-hidden">
          {/* Podsumowanie puli */}
          <div className="bg-noir-panel border border-noir-border rounded-xl p-3">
            <div className="flex items-baseline justify-between">
              <span className="text-xs uppercase tracking-wider text-muted-rose">
                Aktywne karty w grze
              </span>
              <span className="text-lg font-bold text-crimson-500">
                {poolSummary.totalEnabled}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {CATEGORY_LIST.map((cat) =>
                poolSummary.counts[cat] > 0 ? (
                  <span
                    key={cat}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] border ${CARD_CATEGORIES[cat].badgeClass}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${CARD_CATEGORIES[cat].dotClass}`} />
                    {CARD_CATEGORIES[cat].shortLabel}: {poolSummary.counts[cat]}
                  </span>
                ) : null,
              )}
              {poolSummary.totalEnabled === 0 && (
                <span className="text-[11px] text-muted-rose">Brak włączonych kart</span>
              )}
            </div>
          </div>

          {/* Tło zielonej karty powiadomień */}
          <div className="bg-emerald-950/30 border border-emerald-700/50 rounded-xl p-2.5 flex items-center gap-2.5">
            <div className="w-10 h-14 rounded bg-felt-green border border-felt-green-border/50 overflow-hidden shrink-0 flex items-center justify-center">
              {db.greenCardBgUrl ? (
                <img
                  src={db.greenCardBgUrl}
                  alt="Zielona karta MG"
                  className="w-full h-full object-cover"
                />
              ) : (
                <ImagePlus className="w-4 h-4 text-emerald-300/80" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-emerald-200">
                Zielona karta (tło MG)
              </div>
              <p className="text-[11px] text-emerald-100/70 truncate">
                Powiadomienia dla graczy
              </p>
              <input
                ref={greenImgInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleGreenBgUpload}
                className="hidden"
              />
              <button
                onClick={() => greenImgInputRef.current?.click()}
                disabled={uploading}
                className="mt-1 text-[11px] px-2 py-0.5 rounded bg-emerald-800/70 hover:bg-emerald-700 text-emerald-50 transition cursor-pointer"
              >
                {db.greenCardBgUrl ? 'Zmień grafikę' : 'Wgraj grafikę'}
              </button>
            </div>
          </div>

          {/* Tło czerwonej karty powiadomień */}
          <div className="bg-red-950/30 border border-red-700/50 rounded-xl p-2.5 flex items-center gap-2.5">
            <div className="w-10 h-14 rounded bg-red-950 border border-red-500/50 overflow-hidden shrink-0 flex items-center justify-center">
              {db.redCardBgUrl ? (
                <img
                  src={db.redCardBgUrl}
                  alt="Czerwona karta MG"
                  className="w-full h-full object-cover"
                />
              ) : (
                <ImagePlus className="w-4 h-4 text-red-300/80" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-red-200">
                Czerwona karta (tło MG)
              </div>
              <p className="text-[11px] text-red-100/70 truncate">
                Ważne / alarmowe wiadomości
              </p>
              <input
                ref={redImgInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleRedBgUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => redImgInputRef.current?.click()}
                disabled={uploading}
                className="mt-1 text-[11px] px-2 py-0.5 rounded bg-red-800/70 hover:bg-red-700 text-red-50 transition cursor-pointer"
              >
                {db.redCardBgUrl ? 'Zmień grafikę' : 'Wgraj grafikę'}
              </button>
            </div>
          </div>

          {/* Wyszukiwanie i filtr */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-muted-rose absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Szukaj karty..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-noir-panel border border-noir-border focus:border-crimson-500 focus:outline-none text-xs"
              />
            </div>
            <div className="flex gap-2">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as CardCategory | 'all')}
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-noir-panel border border-noir-border focus:border-crimson-500 focus:outline-none text-xs"
              >
                <option value="all">Wszystkie kategorie ({db.cards.length})</option>
                {CATEGORY_LIST.map((cat) => (
                  <option key={cat} value={cat}>
                    {CARD_CATEGORIES[cat].label}
                  </option>
                ))}
              </select>
              <button
                onClick={handleAddCard}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-crimson-600 hover:bg-crimson-500 text-xs font-semibold text-white transition cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Nowa
              </button>
            </div>
          </div>

          {/* Lista kart */}
          <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
            {filteredCards.map((card) => {
              const isSelected = card.id === selectedCardId
              const meta = CARD_CATEGORIES[card.category]
              return (
                <div
                  key={card.id}
                  onClick={() => {
                    setSelectedCardId(card.id)
                    setSelectedFieldId(null)
                    setTool('cursor')
                  }}
                  className={`flex items-center gap-2.5 p-2 rounded-lg border transition cursor-pointer ${
                    isSelected
                      ? 'bg-crimson-700/30 border-crimson-500'
                      : 'bg-noir-panel border-noir-border hover:border-crimson-700'
                  } ${card.enabled ? '' : 'opacity-55'}`}
                >
                  <div className="w-9 h-12 rounded bg-noir-bg border border-noir-border overflow-hidden shrink-0 flex items-center justify-center">
                    {card.imageUrl ? (
                      <img src={card.imageUrl} alt={card.name} className="w-full h-full object-cover" />
                    ) : (
                      <ImagePlus className="w-3.5 h-3.5 text-muted-rose/60" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold truncate flex items-center gap-1">
                      <span className="truncate">{card.name}</span>
                      {card.isSecret && <span title="Ukryty efekt">🤫</span>}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-muted-rose">
                      <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                      <span>{meta.shortLabel}</span>
                      <span>• {card.copies}×</span>
                      <span>• {card.fields.length} pól</span>
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      updateDb((prev) => ({
                        ...prev,
                        cards: prev.cards.map((c) =>
                          c.id === card.id ? { ...c, enabled: !c.enabled } : c,
                        ),
                      }))
                    }}
                    title={card.enabled ? 'Wyłącz z rozgrywki' : 'Włącz do rozgrywki'}
                    className="p-1.5 rounded hover:bg-noir-surface text-muted-rose hover:text-parchment cursor-pointer"
                  >
                    {card.enabled ? (
                      <Eye className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              )
            })}

            {filteredCards.length === 0 && (
              <div className="text-center py-8 text-xs text-muted-rose">
                Brak kart spełniających filtr.
              </div>
            )}
          </div>
        </aside>

        {/* ŚRODKOWA KOLUMNA: podgląd i rysowanie pól */}
        <section className="p-4 flex flex-col gap-3 min-h-[420px] lg:max-h-[calc(100vh-69px)] overflow-y-auto">
          {!selectedCard ? (
            <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-noir-border rounded-2xl p-10 text-center">
              <ImagePlus className="w-10 h-10 text-crimson-500/80 mb-3" />
              <h2 className="text-xl font-bold">Brak wybranej karty</h2>
              <p className="text-sm text-muted-rose mt-1 max-w-sm">
                Dodaj pierwszą kartę, wgraj jej grafikę PNG/JPG i zaznacz myszką miejsca do
                wpisywania oraz zakreślania.
              </p>
              <button
                onClick={handleAddCard}
                className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-crimson-600 hover:bg-crimson-500 text-white font-semibold text-sm transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Dodaj pierwszą kartę
              </button>
            </div>
          ) : (
            <>
              {/* Pasek narzędzi */}
              <div className="bg-noir-surface border border-noir-border rounded-xl p-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
				  <button
					onClick={() => setTool('cursor')}
					className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border transition cursor-pointer ${
					  tool === 'cursor'
						? 'bg-crimson-600 border-crimson-500 text-white font-semibold'
						: 'bg-noir-panel border-noir-border hover:border-crimson-600'
					}`}
				  >
					<MousePointer2 className="w-3.5 h-3.5" />
					Zaznacz / Przesuń
				  </button>
				  <button
					onClick={() => setTool('text')}
					className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border transition cursor-pointer ${
					  tool === 'text'
						? 'bg-sky-700 border-sky-400 text-white font-semibold'
						: 'bg-noir-panel border-noir-border hover:border-sky-500'
					}`}
				  >
					<Type className="w-3.5 h-3.5" />
					Pole tekstowe
				  </button>
				  <button
					onClick={() => setTool('checkbox')}
					className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border transition cursor-pointer ${
					  tool === 'checkbox'
						? 'bg-emerald-700 border-emerald-400 text-white font-semibold'
						: 'bg-noir-panel border-noir-border hover:border-emerald-500'
					}`}
				  >
					<CheckSquare className="w-3.5 h-3.5" />
					Checkbox
				  </button>
				  <button
					onClick={() => setTool('select')}
					className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border transition cursor-pointer ${
					  tool === 'select'
						? 'bg-amber-700 border-amber-400 text-white font-semibold'
						: 'bg-noir-panel border-noir-border hover:border-amber-500'
					}`}
				  >
					<List className="w-3.5 h-3.5" />
					Lista wyboru
				  </button>
				</div>
				<span className="text-[11px] text-muted-rose px-1">
				  {tool === 'cursor'
					? 'Kliknij pole, aby je edytować lub przeciągnąć.'
					: 'Przeciągnij prostokąt na obrazku karty.'}
				</span>
              </div>

              {/* Obszar podglądu karty */}
              <div className="flex-1 bg-noir-surface border border-noir-border rounded-2xl p-4 flex items-center justify-center min-h-[380px]">
                <input
                  ref={cardImgInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleCardImageUpload}
                  className="hidden"
                />

                {!selectedCard.imageUrl ? (
                  <button
                    onClick={() => cardImgInputRef.current?.click()}
                    disabled={uploading}
                    className="w-72 h-96 rounded-xl border-2 border-dashed border-noir-border hover:border-crimson-500 bg-noir-panel/70 flex flex-col items-center justify-center gap-3 p-6 text-center transition cursor-pointer"
                  >
                    {uploading ? (
                      <Loader2 className="w-8 h-8 animate-spin text-crimson-500" />
                    ) : (
                      <ImagePlus className="w-10 h-10 text-crimson-500" />
                    )}
                    <span className="font-semibold text-sm">Wgraj grafikę karty</span>
                    <span className="text-xs text-muted-rose">
                      PNG, JPG lub WEBP (zapisze się w <code>public/cards/img/</code>)
                    </span>
                  </button>
                ) : (
                  <div
                    ref={canvasRef}
                    onPointerDown={handleCanvasPointerDown}
                    onPointerMove={handleCanvasPointerMove}
                    onPointerUp={handleCanvasPointerUp}
                    className={`relative inline-block select-none touch-none rounded-lg overflow-hidden shadow-2xl border border-noir-border ${
                      tool === 'cursor' ? 'cursor-default' : 'cursor-crosshair'
                    }`}
                  >
                    <img
                      src={selectedCard.imageUrl}
                      alt={selectedCard.name}
                      draggable={false}
                      className="block max-w-full max-h-[68vh] w-auto h-auto pointer-events-none"
                    />

                    {/* Istniejące pola */}
                    {selectedCard.fields.map((field) => {
                      const isSel = field.id === selectedFieldId
                      return (
                        <button
                          key={field.id}
                          type="button"
                          onPointerDown={(e) => handleFieldPointerDown(e, field)}
                          style={{
                            left: `${field.xPct}%`,
                            top: `${field.yPct}%`,
                            width: `${field.wPct}%`,
                            height: `${field.hPct}%`,
                          }}
                          title={`${field.label} (${field.type})`}
                          className={`absolute rounded flex items-center justify-center text-[10px] font-semibold px-1 overflow-hidden cursor-move transition ${fieldStyle(
                            field.type,
                            isSel,
                          )}`}
                        >
                          <span className="truncate drop-shadow">
                            {field.type === 'checkbox' ? '☑' : field.label}
                          </span>
                        </button>
                      )
                    })}

                    {/* Aktualnie rysowany prostokąt */}
                    {drawRect && (
                      <div
                        style={{
                          left: `${Math.min(drawRect.startX, drawRect.curX)}%`,
                          top: `${Math.min(drawRect.startY, drawRect.curY)}%`,
                          width: `${Math.abs(drawRect.curX - drawRect.startX)}%`,
                          height: `${Math.abs(drawRect.curY - drawRect.startY)}%`,
                        }}
                        className="absolute border-2 border-white bg-crimson-500/30 pointer-events-none rounded"
                      />
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </section>

        {/* PRAWA KOLUMNA: ustawienia karty i zaznaczonego pola */}
        <aside className="border-t lg:border-t-0 lg:border-l border-noir-border bg-noir-surface p-3 space-y-4 lg:max-h-[calc(100vh-69px)] overflow-y-auto">
          {!selectedCard ? (
            <div className="text-xs text-muted-rose p-4 text-center">
              Wybierz kartę z listy po lewej, aby edytować jej parametry.
            </div>
          ) : (
            <>
              {/* Parametry karty */}
              <div className="bg-noir-panel border border-noir-border rounded-xl p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold tracking-wide">Ustawienia karty</h2>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={handleDuplicateCard}
                      title="Duplikuj kartę"
                      className="p-1.5 rounded bg-noir-surface border border-noir-border hover:border-crimson-500 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={handleDeleteCard}
                      title="Usuń kartę"
                      className="p-1.5 rounded bg-noir-surface border border-noir-border hover:border-red-500 text-red-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-muted-rose mb-1">Nazwa karty</label>
                  <input
                    type="text"
                    value={selectedCard.name}
                    onChange={(e) => updateSelectedCard({ name: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-noir-surface border border-noir-border focus:border-crimson-500 focus:outline-none text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-muted-rose mb-1">Kategoria</label>
                    <select
                      value={selectedCard.category}
                      onChange={(e) =>
                        updateSelectedCard({ category: e.target.value as CardCategory })
                      }
                      className="w-full px-2 py-1.5 rounded-lg bg-noir-surface border border-noir-border focus:border-crimson-500 focus:outline-none text-xs"
                    >
                      {CATEGORY_LIST.map((cat) => (
                        <option key={cat} value={cat}>
                          {CARD_CATEGORIES[cat].shortLabel}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-muted-rose mb-1">Liczba kopii</label>
                    <input
                      type="number"
                      min={0}
                      max={99}
                      value={selectedCard.copies}
                      onChange={(e) =>
                        updateSelectedCard({
                          copies: Math.max(0, parseInt(e.target.value || '0', 10)),
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-noir-surface border border-noir-border focus:border-crimson-500 focus:outline-none text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-muted-rose mb-1">
                      Siła (1–5)
                    </label>
                    <select
                      value={selectedCard.power ?? ''}
                      onChange={(e) =>
                        updateSelectedCard({
                          power: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                      className="w-full px-2 py-1.5 rounded-lg bg-noir-surface border border-noir-border focus:border-crimson-500 focus:outline-none text-xs"
                    >
                      <option value="">Brak</option>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-end">
                    <button
                      onClick={() => cardImgInputRef.current?.click()}
                      disabled={uploading}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-noir-surface border border-noir-border hover:border-crimson-500 text-xs transition cursor-pointer"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      {selectedCard.imageUrl ? 'Zmień PNG' : 'Wgraj PNG'}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 pt-1">
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedCard.enabled}
                      onChange={(e) => updateSelectedCard({ enabled: e.target.checked })}
                      className="accent-crimson-600"
                    />
                    <span>Włączona do rozgrywki</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedCard.isSecret)}
                      onChange={(e) => updateSelectedCard({ isSecret: e.target.checked })}
                      className="accent-crimson-600"
                    />
                    <span>Efekt ukryty (🤫)</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedCard.isOneTime)}
                      onChange={(e) => updateSelectedCard({ isOneTime: e.target.checked })}
                      className="accent-crimson-600"
                    />
                    <span>Karta jednorazowa</span>
                  </label>
                </div>

                <div>
                  <label className="block text-[11px] text-muted-rose mb-1">
                    Opis / notatka dla MG
                  </label>
                  <textarea
                    rows={3}
                    value={selectedCard.description ?? ''}
                    onChange={(e) => updateSelectedCard({ description: e.target.value })}
                    placeholder="Krótki opis działania karty..."
                    className="w-full px-2.5 py-1.5 rounded-lg bg-noir-surface border border-noir-border focus:border-crimson-500 focus:outline-none text-xs resize-y"
                  />
                </div>
              </div>

              {/* Edycja wybranego pola */}
              <div className="bg-noir-panel border border-noir-border rounded-xl p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold tracking-wide">
                    Pola interaktywne ({selectedCard.fields.length})
                  </h2>
                  {selectedField && (
                    <button
                      onClick={handleDeleteField}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-red-950/70 border border-red-800 hover:border-red-500 text-red-200 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Usuń
                    </button>
                  )}
                </div>

                {!selectedField ? (
                  <p className="text-xs text-muted-rose">
                    Wybierz narzędzie nad obrazkiem i narysuj prostokąt na karcie albo kliknij
                    istniejące pole, aby je edytować.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-[11px] text-muted-rose mb-1">Etykieta</label>
                      <input
                        type="text"
                        value={selectedField.label}
                        onChange={(e) => updateSelectedField({ label: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-noir-surface border border-noir-border focus:border-crimson-500 focus:outline-none text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-muted-rose mb-1">Typ pola</label>
                      <select
                        value={selectedField.type}
                        onChange={(e) =>
                          updateSelectedField({ type: e.target.value as CardFieldType })
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-noir-surface border border-noir-border focus:border-crimson-500 focus:outline-none text-xs"
                      >
                        <option value="text">Pole tekstowe</option>
                        <option value="checkbox">Checkbox (zakreślenie)</option>
                        <option value="select">Lista wyboru</option>
                      </select>
                    </div>

                    {selectedField.type === 'text' && (
                      <div>
                        <label className="block text-[11px] text-muted-rose mb-1">
                          Placeholder
                        </label>
                        <input
                          type="text"
                          value={selectedField.placeholder ?? ''}
                          onChange={(e) => updateSelectedField({ placeholder: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-noir-surface border border-noir-border focus:border-crimson-500 focus:outline-none text-xs"
                        />
                      </div>
                    )}

                    {selectedField.type === 'select' && (
                      <div>
                        <label className="block text-[11px] text-muted-rose mb-1">
                          Opcje (oddzielone przecinkiem)
                        </label>
                        <input
                          type="text"
                          value={optionsText}
                          onChange={(e) => {
                            const val = e.target.value
                            setOptionsText(val)
                            updateSelectedField({
                              options: val
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean),
                            })
                          }}
                          placeholder="np. Ulecz, Głosuj, Zabij, Broń"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-noir-surface border border-noir-border focus:border-crimson-500 focus:outline-none text-xs"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {(
                        [
                          ['xPct', 'X (%)'],
                          ['yPct', 'Y (%)'],
                          ['wPct', 'Szer. (%)'],
                          ['hPct', 'Wys. (%)'],
                        ] as const
                      ).map(([key, label]) => (
                        <div key={key}>
                          <label className="block text-[10px] text-muted-rose mb-0.5">
                            {label}
                          </label>
                          <input
                            type="number"
                            step={0.5}
                            min={0}
                            max={100}
                            value={selectedField[key]}
                            onChange={(e) =>
                              updateSelectedField({
                                [key]: round1(clamp(Number(e.target.value) || 0, 0, 100)),
                              })
                            }
                            className="w-full px-2 py-1 rounded bg-noir-surface border border-noir-border text-xs"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {selectedCard.fields.length > 0 && (
                  <div className="border-t border-noir-border pt-2 space-y-1">
                    {selectedCard.fields.map((f) => (
                      <button
                        key={f.id}
                        onClick={() => {
                          setSelectedFieldId(f.id)
                          setTool('cursor')
                        }}
                        className={`w-full flex items-center justify-between px-2 py-1 rounded text-[11px] text-left cursor-pointer ${
                          f.id === selectedFieldId
                            ? 'bg-crimson-700/35 text-white'
                            : 'hover:bg-noir-surface text-muted-rose'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 truncate">
                          {f.type === 'text' && <Type className="w-3 h-3 shrink-0" />}
                          {f.type === 'checkbox' && <CheckSquare className="w-3 h-3 shrink-0" />}
                          {f.type === 'select' && <List className="w-3 h-3 shrink-0" />}
                          <span className="truncate">{f.label}</span>
                        </span>
                        <span className="text-[10px] opacity-75">
                          {f.xPct}%, {f.yPct}%
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </aside>
      </main>
    </div>
  )
}