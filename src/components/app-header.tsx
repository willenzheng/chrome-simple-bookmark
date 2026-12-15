import { Moon, Search, Sun, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SidebarTrigger } from '@/components/ui/sidebar'
import type { Theme } from '@/hooks/use-theme'

interface AppHeaderProps {
  theme: Theme
  onToggleTheme: () => void
  searchQuery: string
  onSearchChange: (value: string) => void
}

export function AppHeader({
  theme,
  onToggleTheme,
  searchQuery,
  onSearchChange,
}: AppHeaderProps) {
  // h-12 和左侧 SidebarHeader 的 h-12 对齐，保证两栏顶部高度一致
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b bg-background px-3 py-0">
      <SidebarTrigger aria-label="展开或收起标签栏" title="展开或收起标签栏" />

      <div className="ml-auto flex items-center gap-2">
        <div className="relative w-64">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="搜索书签或标签..."
            aria-label="搜索书签或标签"
            className="h-9 pr-8 pl-8"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="清空搜索"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? '切换到亮色模式' : '切换到深色模式'}
          title={theme === 'dark' ? '切换到亮色模式' : '切换到深色模式'}
        >
          {theme === 'dark' ? (
            <Sun className="size-4" aria-hidden />
          ) : (
            <Moon className="size-4" aria-hidden />
          )}
        </Button>
      </div>
    </header>
  )
}
