import { useEffect, useState } from 'react'
import { Check, Lock, Save, Send, X } from 'lucide-react'
import type { CardDefinition } from '../../types/game'
import { CARD_CATEGORIES } from '../../data/cardCategories'

interface CardViewerProps {
  card: CardDefinition
  initialValues: Record<string, string | boolean>
  editable: boolean
  submitted?: boolean
  onSaveDraft?: (values: Record<string, string | boolean>) => void
  onSubmit?: (values: Record<string, string | boolean>) => void
  onClose: () => void
}

export default function CardViewer({
  card,
  initialValues,
  editable,
  submitted = false,
  onSaveDraft,
  onSubmit,
  onClose,
}: CardViewerProps) {
  const [values, setValues] = useState<Record<string, string | boolean>>(initialValues)

  useEffect(() => {
    setValues(initialValues)
  }, [card.id, initialValues])

  const meta = CARD_CATEGORIES[card.category]

  const setFieldValue = (fieldId: string, val: string | boolean) => {
    setValues((prev) => ({ ...prev, [fieldId]: val }))
  }

  return (
    <div
      className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[94vh] bg-noir-surface border border-noir-border rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Nagłówek karty */}
        <div className="px-4 py-3 border-b border-noir-border flex items-center justify-between gap-3 bg-noir-panel/80">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-display font-bold truncate">
                {card.name}
              </h2>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] border ${meta.badgeClass}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                {meta.shortLabel}
              </span>
              {card.power !== undefined && (
                <span className="px-2 py-0.5 rounded bg-noir-bg border border-noir-border text-[11px] font-semibold">
                  Siła: {card.power}
                </span>
              )}
              {card.isSecret && <span title="Ukryty efekt">🤫</span>}
              {card.isOneTime && (
                <span className="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-600/60 text-[10px] text-amber-200">
                  Jednorazowa
                </span>
              )}
              {submitted && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/60 text-[10px] text-emerald-200">
                  <Lock className="w-3 h-3" />
                  Wysłana do MG
                </span>
              )}
            </div>
            {card.description && (
              <p className="text-xs text-muted-rose mt-1 line-clamp-2">{card.description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-noir-surface border border-noir-border hover:border-crimson-500 text-muted-rose hover:text-parchment cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Treść: grafika z polami lub karta zastępcza */}
        <div className="flex-1 overflow-y-auto p-4 flex flex-col items-center justify-center gap-4 bg-noir-bg/60">
          {card.imageUrl ? (
            <div className="relative inline-block max-w-full rounded-xl overflow-hidden shadow-2xl border border-noir-border">
              <img
                src={card.imageUrl}
                alt={card.name}
                draggable={false}
                className="block max-w-full max-h-[60vh] w-auto h-auto select-none"
              />

              {card.fields.map((field) => {
                const rawVal = values[field.id]
                const posStyle = {
                  left: `${field.xPct}%`,
                  top: `${field.yPct}%`,
                  width: `${field.wPct}%`,
                  height: `${field.hPct}%`,
                }

                if (field.type === 'checkbox') {
                  const checked = Boolean(rawVal)
                  return (
                    <button
                      key={field.id}
                      type="button"
                      disabled={!editable}
                      onClick={() => setFieldValue(field.id, !checked)}
                      style={posStyle}
                      title={field.label}
                      className={`absolute rounded flex items-center justify-center transition border-2 ${
                        checked
                          ? 'bg-emerald-600/80 border-emerald-200 text-white shadow'
                          : 'bg-black/45 border-white/60 text-transparent hover:bg-black/60'
                      } ${editable ? 'cursor-pointer' : 'cursor-default'}`}
                    >
                      <Check className="w-4 h-4 max-w-[85%] max-h-[85%] stroke-[3]" />
                    </button>
                  )
                }

                if (field.type === 'select') {
                  const options = field.options ?? []
                  return (
                    <select
                      key={field.id}
                      disabled={!editable}
                      value={typeof rawVal === 'string' ? rawVal : ''}
                      onChange={(e) => setFieldValue(field.id, e.target.value)}
                      style={posStyle}
                      title={field.label}
                      className="absolute rounded bg-black/75 border border-amber-300/80 text-white text-[11px] sm:text-xs font-semibold px-1 focus:outline-none focus:border-white disabled:opacity-95"
                    >
                      <option value="">{field.label}...</option>
                      {options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  )
                }

                return (
                  <input
                    key={field.id}
                    type="text"
                    readOnly={!editable}
                    value={typeof rawVal === 'string' ? rawVal : ''}
                    onChange={(e) => setFieldValue(field.id, e.target.value)}
                    placeholder={field.placeholder || field.label}
                    style={posStyle}
                    title={field.label}
                    className="absolute rounded bg-black/70 border border-sky-300/80 text-white placeholder:text-white/50 text-[11px] sm:text-xs font-semibold px-1.5 focus:outline-none focus:border-white focus:bg-black/85"
                  />
                )
              })}
            </div>
          ) : (
            <div className="w-full max-w-sm rounded-2xl border-2 border-crimson-700 bg-gradient-to-b from-noir-panel to-noir-bg p-5 space-y-4 shadow-xl">
              <div className="text-center">
                <div className="text-[11px] uppercase tracking-[0.2em] text-muted-rose">
                  Brak grafiki PNG — podgląd roboczy
                </div>
                <div className="mt-1 text-xl font-display font-bold text-parchment">
                  {card.name}
                </div>
                {card.description && (
                  <p className="mt-2 text-xs text-muted-rose">{card.description}</p>
                )}
              </div>

              {card.fields.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-noir-border">
                  {card.fields.map((field) => {
                    const rawVal = values[field.id]
                    if (field.type === 'checkbox') {
                      return (
                        <label
                          key={field.id}
                          className="flex items-center gap-2 text-sm cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            disabled={!editable}
                            checked={Boolean(rawVal)}
                            onChange={(e) => setFieldValue(field.id, e.target.checked)}
                            className="accent-crimson-600 w-4 h-4"
                          />
                          <span>{field.label}</span>
                        </label>
                      )
                    }
                    if (field.type === 'select') {
                      return (
                        <div key={field.id}>
                          <label className="block text-[11px] text-muted-rose mb-1">
                            {field.label}
                          </label>
                          <select
                            disabled={!editable}
                            value={typeof rawVal === 'string' ? rawVal : ''}
                            onChange={(e) => setFieldValue(field.id, e.target.value)}
                            className="w-full px-3 py-2 rounded-lg bg-noir-surface border border-noir-border text-sm focus:border-crimson-500 focus:outline-none"
                          >
                            <option value="">Wybierz...</option>
                            {(field.options ?? []).map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </div>
                      )
                    }
                    return (
                      <div key={field.id}>
                        <label className="block text-[11px] text-muted-rose mb-1">
                          {field.label}
                        </label>
                        <input
                          type="text"
                          readOnly={!editable}
                          value={typeof rawVal === 'string' ? rawVal : ''}
                          onChange={(e) => setFieldValue(field.id, e.target.value)}
                          placeholder={field.placeholder || 'Wpisz...'}
                          className="w-full px-3 py-2 rounded-lg bg-noir-surface border border-noir-border text-sm focus:border-crimson-500 focus:outline-none"
                        />
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {card.fields.length === 0 && card.imageUrl && (
            <p className="text-xs text-muted-rose">
              Ta karta nie ma jeszcze zdefiniowanych pól interaktywnych (możesz je dodać w Trybie
              Deweloperskim).
            </p>
          )}
        </div>

        {/* Stopka z akcjami */}
        <div className="px-4 py-3 border-t border-noir-border bg-noir-panel/80 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-noir-surface border border-noir-border hover:border-crimson-500 text-xs font-semibold cursor-pointer"
          >
            {editable ? 'Anuluj' : 'Zamknij'}
          </button>

          {editable && onSaveDraft && (
            <button
              type="button"
              onClick={() => {
                onSaveDraft(values)
                onClose()
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-noir-surface border border-sky-500/60 hover:border-sky-400 text-xs font-semibold text-sky-200 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Zapisz szkic
            </button>
          )}

          {editable && onSubmit && (
            <button
              type="button"
              onClick={() => {
                onSubmit(values)
                onClose()
              }}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-crimson-600 hover:bg-crimson-500 text-xs font-display font-bold tracking-wider text-white cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Zapisz / Wyślij do MG
            </button>
          )}
        </div>
      </div>
    </div>
  )
}