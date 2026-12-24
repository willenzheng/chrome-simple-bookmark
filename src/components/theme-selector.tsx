import { useId } from 'react'
import { cn } from 'cn'

import type { Theme } from '@/hooks/use-theme'
import { THEME_OPTIONS } from '@/lib/theme-options'

interface ThemeSelectorProps {
  value: Theme
  onChange: (theme: Theme) => void
  className?: string
}

/** 主题三选一：原生单选框，键盘方向键也能切换 */
export function ThemeSelector({
  value,
  onChange,
  className,
}: ThemeSelectorProps) {
  const groupName = useId()

  return (
    <fieldset className={cn('min-w-0', className)}>
      <legend className="sr-only">主题</legend>
      <div className="grid grid-cols-3 gap-1.5">
        {THEME_OPTIONS.map((option) => {
          const Icon = option.icon
          const selected = value === option.value

          return (
            <label
              key={option.value}
              className={cn(
                'flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-colors select-none has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50',
                selected
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <input
                type="radio"
                name={groupName}
                value={option.value}
                checked={selected}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              <Icon className="size-3.5 shrink-0" aria-hidden />
              <span>{option.label}</span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
