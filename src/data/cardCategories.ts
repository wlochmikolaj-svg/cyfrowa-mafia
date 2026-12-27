import type { CardCategory } from '../types/game'

export interface CategoryMeta {
  label: string
  shortLabel: string
  badgeClass: string
  dotClass: string
}

export const CARD_CATEGORIES: Record<CardCategory, CategoryMeta> = {
  impostor: {
    label: 'Impostorzy',
    shortLabel: 'Impostor',
    badgeClass: 'bg-red-950/90 text-red-200 border-red-700/70',
    dotClass: 'bg-red-500',
  },
  crewmate: {
    label: 'Crewmates',
	shortLabel: 'Crewmate',
    badgeClass: 'bg-sky-950/90 text-sky-200 border-sky-700/70',
    dotClass: 'bg-sky-400',
  },
  neutral: {
    label: 'Neutralni',
    shortLabel: 'Neutralny',
    badgeClass: 'bg-amber-950/90 text-amber-200 border-amber-700/70',
    dotClass: 'bg-amber-400',
  },
  common: {
    label: 'Wspólne',
    shortLabel: 'Wspólna',
    badgeClass: 'bg-stone-900 text-stone-200 border-stone-600/70',
    dotClass: 'bg-stone-300',
  },
  green: {
    label: 'Zielone (losowanie / MG)',
    shortLabel: 'Zielona',
    badgeClass: 'bg-emerald-950/90 text-emerald-200 border-emerald-600/70',
    dotClass: 'bg-emerald-400',
  },
  red: {
    label: 'Czerwone (losowanie)',
    shortLabel: 'Czerwona',
    badgeClass: 'bg-rose-950/90 text-rose-200 border-rose-600/70',
    dotClass: 'bg-rose-500',
  },
  token: {
    label: 'Żetony / pomocnicze',
    shortLabel: 'Pomocnicza',
    badgeClass: 'bg-purple-950/90 text-purple-200 border-purple-600/70',
    dotClass: 'bg-purple-400',
  },
}

export const CATEGORY_LIST = Object.keys(CARD_CATEGORIES) as CardCategory[]