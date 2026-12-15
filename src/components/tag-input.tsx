import { Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import {
  Command,
  CommandEmpty,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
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
 *  - 输入时弹出建议列表（取代原生 datalist）
 *  - Tab 补全到第一个前缀匹配的标签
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
  const matches = query
    ? suggestions
        .filter(
          (tag) =>
            !taken.includes(tag) &&
            tag.toLowerCase().includes(query.toLowerCase()),
        )
        .slice(0, 50)
    : []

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
          className={cn('h-6 w-24 px-2 text-xs', className)}
          onChange={(event) => {
            setValue(event.target.value)
            setOpen(true)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Tab') {
              event.preventDefault()
              if (matches[0]) setValue(matches[0])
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
        className="w-56 p-1"
        // 阻止 popover 抢走 input 焦点，否则 onBlur 会先把当前文本提交掉
        onMouseDown={(event) => event.preventDefault()}
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <Command shouldFilter={false}>
          <CommandList>
            <CommandEmpty>没有匹配的标签</CommandEmpty>
            {matches.map((tag) => (
              <CommandItem key={tag} value={tag} onSelect={() => commit(tag)}>
                {tag}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
