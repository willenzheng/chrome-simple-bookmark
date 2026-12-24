import { SquareCheck, TagPlus, X } from 'lucide-react'

import { Button } from '@/components/ui/button'

interface BulkSelectionBarProps {
  selectedCount: number
  /** 当前筛选 / 搜索结果的总数（也是「全选」的范围） */
  totalCount: number
  allSelected: boolean
  onToggleAll: () => void
  onAddTag: () => void
  onCancel: () => void
}

/** 批量选择模式下的工具条：全选 / 添加标签 / 退出 */
export function BulkSelectionBar({
  selectedCount,
  totalCount,
  allSelected,
  onToggleAll,
  onAddTag,
  onCancel,
}: BulkSelectionBarProps) {
  return (
    <div
      role="region"
      aria-label="批量操作"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border bg-muted/50 px-3 py-2"
    >
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <span className="font-medium" aria-live="polite">
          已选 {selectedCount} 个书签
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          共 {totalCount} 个
        </span>
        <span className="text-xs text-muted-foreground">
          点卡片选中或取消
        </span>
      </p>

      <div className="ml-auto flex flex-wrap items-center gap-1.5">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={onToggleAll}
          disabled={totalCount === 0}
        >
          <SquareCheck aria-hidden />
          {allSelected ? '取消全选' : `全选 ${totalCount} 个`}
        </Button>
        <Button
          type="button"
          size="xs"
          onClick={onAddTag}
          disabled={selectedCount === 0}
        >
          <TagPlus aria-hidden />
          添加标签
        </Button>
        <Button type="button" variant="outline" size="xs" onClick={onCancel}>
          <X aria-hidden />
          退出批量选择
        </Button>
      </div>
    </div>
  )
}
