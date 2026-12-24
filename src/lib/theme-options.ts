import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react'

import type { Theme } from '@/hooks/use-theme'

interface ThemeOption {
  value: Theme
  label: string
  icon: LucideIcon
}

export const THEME_OPTIONS: ThemeOption[] = [
  { value: 'light', label: '浅色', icon: Sun },
  { value: 'dark', label: '深色', icon: Moon },
  { value: 'system', label: '跟随系统', icon: Monitor },
]
