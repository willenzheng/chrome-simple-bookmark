import { Check, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { Input } from '@/components/ui/input'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { normalizeTagInput } from '@/lib/bookmarks'
import { cn } from 'cn'

interface TagInputProps {
  /** 全部已有标签，用于补全 */
  suggestions: string[]
  /** 当前书签已有的标签，不再重复提示 */
  taken: string[]
  onCommit: (tag: string) => void
  className?: string
}

/**
 * 书签卡片上的「添加标签」控件。
 *
 * 平时只显示一个 + 图标，点了才展开输入框：
 *  - 一聚焦就把「全部标签」弹出来供点选（已在当前书签上的打勾并禁用）
 *  - 输入文字则按子串过滤
 *  - Tab 补全到第一个还能加的匹配项
 *  - Enter 或失焦时保存
 *  - Esc 取消
 */
export function TagInput({
  suggestions,
  taken,
  onCommit,
  className,
}: TagInputProps) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState('')
  const [open, setOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (editing) inputRef.current?.focus()
  }, [editing])

  const query = normalizeTagInput(value)
  // 输入框空着的时候也把「全部标签」列出来让人点，不用非得先打字。
  // 已经在当前书签上的标签保留在列表里（打勾 + 禁用），这样能看到全貌。
  const matches = (
    query
      ? suggestions.filter((tag) =>
          tag.toLowerCase().includes(query.toLowerCase()),
        )
      : suggestions
  ).slice(0, 50)

  /** Tab 补全只补还能加的标签，别补到已添加的上面去 */
  const firstAddable = matches.find((tag) => !taken.includes(tag))

  const close = () => {
    setValue('')
    setOpen(false)
    setEditing(false)
  }

  const commit = (raw: string) => {
    const tag = normalizeTagInput(raw)
    if (tag && !taken.includes(tag)) onCommit(tag)
    close()
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        aria-label="添加标签"
        title="添加标签"
        className={cn(
          'inline-flex size-5 cursor-pointer items-center justify-center rounded-full border border-dashed text-muted-foreground transition-colors hover:border-solid hover:bg-accent hover:text-foreground',
          className,
        )}
      >
        <Plus className="size-3" aria-hidden />
      </button>
    )
  }

  return (
    <Popover open={open && matches.length > 0} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <Input
          ref={inputRef}
          value={value}
          placeholder="+标签"
          aria-label="添加标签"
          // 高度和字号都对齐那个「+」按钮（20px / 12px），
          // 否则从图标切成输入框时标签行会从 20px 涨到 24px，整个卡片往下抖一下。
          // 字号必须写 `md:text-xs`：Input 自带 `text-base md:text-sm`，
          // 那个响应式变体不是同一个分组，光写 `text-xs` 盖不住它。
          className={cn('h-5 w-24 px-2 py-0 text-xs md:text-xs', className)}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setValue(event.target.value)
            setOpen(true)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Tab') {
              event.preventDefault()
              if (firstAddable) setValue(firstAddable)
              return
            }
            if (event.key === 'Enter') {
              event.preventDefault()
              commit(value)
              return
            }
            if (event.key === 'Escape') {
              event.preventDefault()
              close()
            }
          }}
          onBlur={() => commit(value)}
        />
      </PopoverAnchor>

      <PopoverContent
        align="start"
        sideOffset={4}
        // 平铺而不是单列滚动：宽度给够，标签多的时候自己换行；
        // 只有极端多（超过可视高度）才由 max-h 兜底滚动。
        className="w-80 max-h-(--radix-popover-content-available-height) overflow-y-auto p-2"
        // 阻止 popover 抢走 input 焦点，否则 onBlur 会先把当前文本提交掉
        onMouseDown={(event) => event.preventDefault()}
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <div
          role="listbox"
          aria-label="可选标签"
          className="flex flex-wrap gap-1"
        >
          {matches.map((tag) => {
            const alreadyTaken = taken.includes(tag)
            return (
              <button
                key={tag}
                type="button"
                role="option"
                aria-selected={alreadyTaken}
                disabled={alreadyTaken}
                title={alreadyTaken ? '已经加过这个标签' : `添加标签 "${tag}"`}
                onClick={() => commit(tag)}
                className={cn(
                  'inline-flex h-6 max-w-full items-center gap-1 rounded-full border border-transparent px-2 text-xs font-medium whitespace-nowrap transition-colors',
                  alreadyTaken
                    ? 'cursor-not-allowed bg-muted text-muted-foreground'
                    : 'cursor-pointer bg-secondary text-secondary-foreground hover:bg-secondary/80',
                )}
              >
                {alreadyTaken && <Check className="size-3" aria-hidden />}
                {tag}
              </button>
            )
          })}
        </div>
      </PopoverContent>
    </Popover>
  )
}
