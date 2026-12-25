import { ListChecks, Search, Shuffle, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SidebarTrigger } from '@/components/ui/sidebar'

interface AppHeaderProps {
  /** 当前筛选 / 搜索结果的标题（「全部书签」、标签名或搜索词） */
  title: string
  /** 当前筛选结果里的书签数 */
  count: number
  /** 有选中的标签时传入：显示清除当前筛选按钮 */
  onClearFilter?: () => void
  /** 当前筛选结果非空且不在批量选择模式时传入：显示批量选择入口 */
  onStartSelecting?: () => void
  /** 当前筛选结果多于一条时传入：显示「随机排序」按钮 */
  onShuffle?: () => void
  searchQuery: string
  onSearchChange: (value: string) => void
}

export function AppHeader({
  title,
  count,
  onClearFilter,
  onStartSelecting,
  onShuffle,
  searchQuery,
  onSearchChange,
}: AppHeaderProps) {
  // h-12 和左侧 SidebarHeader 的 h-12 对齐，保证两栏顶部高度一致
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b bg-background px-3 py-0">
      <SidebarTrigger aria-label="展开或收起标签栏" title="展开或收起标签栏" />

      {/* 原来的内容区标题行并进了顶栏，把高度让给书签卡片 */}
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <h2 className="truncate text-sm font-medium">{title}</h2>
        {onClearFilter && (
          <button
            type="button"
            onClick={onClearFilter}
            aria-label="清除当前筛选"
            title="清除当前筛选"
            className="shrink-0 rounded-sm p-0.5 text-muted-foreground transition-colors hover:text-foreground"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        )}
        <span className="ml-1 shrink-0 text-xs text-muted-foreground tabular-nums">
          {count} 个书签
        </span>
        {onShuffle && (
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            onClick={onShuffle}
            aria-label="随机排序"
            title="随机排序当前书签"
            className="shrink-0"
          >
            <Shuffle aria-hidden />
          </Button>
        )}
        {onStartSelecting && (
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            onClick={onStartSelecting}
            aria-label="批量选择"
            title="批量选择：批量选中书签并添加标签"
            className="shrink-0"
          >
            <ListChecks aria-hidden />
          </Button>
        )}
      </div>

      <div className="relative w-64 max-w-[45%] shrink-0 max-sm:max-w-[36%]">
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
    </header>
  )
}
