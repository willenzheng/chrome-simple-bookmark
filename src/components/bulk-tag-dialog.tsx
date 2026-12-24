import { cn } from 'cn'
import { Check, Plus, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { normalizeTagInput } from '@/lib/bookmarks'

/** 标签在标题里以 #xxx 的形式保存，空白和 # 会截断它 */
const INVALID_TAG_PATTERN = /[#\s]/

/** 一个可点选的已有标签；existingCount 是选中的书签里已经有它的数量 */
export interface BulkTagSuggestion {
  tag: string
  existingCount: number
}

interface BulkTagDialogProps {
  open: boolean
  /** 当前选中的书签数 */
  count: number
  suggestions: BulkTagSuggestion[]
  onClose: () => void
  onAddTags: (tags: string[]) => Promise<void>
}

/**
 * 批量添加标签的对话框。
 *
 * 点已有标签是「多选」而不是把它填进输入框：
 * 列表保持当前过滤结果不变，选中的标签在「已选」区和列表里高亮。
 * 输入框只负责筛选已有标签 / 输入新标签，不会因为点标签而改变。
 *
 * 每次打开由父级用 key 重新挂载，所以输入状态不需要和 props 同步。
 */
export function BulkTagDialog({
  open,
  count,
  suggestions,
  onClose,
  onAddTags,
}: BulkTagDialogProps) {
  const [value, setValue] = useState('')
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const typedTag = normalizeTagInput(value)
  const query = typedTag.toLowerCase()
  const selectedSet = useMemo(() => new Set(selectedTags), [selectedTags])

  const matches = useMemo(
    () =>
      suggestions
        .filter(({ tag }) => tag.toLowerCase().includes(query))
        .slice(0, 50),
    [suggestions, query],
  )

  const hasExactSuggestion =
    typedTag !== '' && suggestions.some(({ tag }) => tag === typedTag)
  /**
   * 输入的内容什么情况下算「要添加的新标签」：
   *  - 匹配不到任何已有标签：就是新标签，可以直接提交
   *  - 正好是某个已有标签：按这个标签提交
   *  - 只是部分匹配（比如输入「开」过滤出「开发」）：当作过滤词，不自动加
   *    —— 真的想新建叫「开」的标签，可以点下面的「添加新标签」按钮
   */
  const typedIsFilterOnly =
    typedTag !== '' && !hasExactSuggestion && matches.length > 0
  const pendingTags = useMemo(() => {
    if (
      typedTag === '' ||
      typedIsFilterOnly ||
      INVALID_TAG_PATTERN.test(typedTag) ||
      selectedSet.has(typedTag)
    ) {
      return selectedTags
    }
    return [...selectedTags, typedTag]
  }, [selectedSet, selectedTags, typedIsFilterOnly, typedTag])

  const canCreateTypedTag =
    typedTag !== '' &&
    !hasExactSuggestion &&
    !INVALID_TAG_PATTERN.test(typedTag) &&
    !selectedSet.has(typedTag)

  const toggleTag = (tag: string) => {
    setSelectedTags((previous) =>
      previous.includes(tag)
        ? previous.filter((item) => item !== tag)
        : [...previous, tag],
    )
    // 不改输入框：当前的过滤词和标签列表保持原样，可以接着多选。
    setError(null)
    inputRef.current?.focus()
  }

  const addTypedTag = () => {
    if (!typedTag) {
      setError('标签名不能为空')
      return
    }
    if (INVALID_TAG_PATTERN.test(typedTag)) {
      setError('标签名不能包含空白或 #')
      return
    }

    const exact = suggestions.find((item) => item.tag === typedTag)
    if (exact && count > 0 && exact.existingCount >= count) {
      setError(`选中的书签都已有标签 #${typedTag}`)
      return
    }

    setSelectedTags((previous) =>
      previous.includes(typedTag) ? previous : [...previous, typedTag],
    )
    setValue('')
    setError(null)
    inputRef.current?.focus()
  }

  const submit = async () => {
    if (saving) return

    if (value.trim()) {
      if (!typedTag) {
        setError('标签名不能为空')
        return
      }
      if (INVALID_TAG_PATTERN.test(typedTag)) {
        setError('标签名不能包含空白或 #')
        return
      }
    }
    if (pendingTags.length === 0) {
      setError(
        typedTag && matches.length > 0
          ? '请点击下方匹配的标签，或点「添加新标签」'
          : '请先选择已有标签，或输入要添加的新标签',
      )
      return
    }

    setSaving(true)
    try {
      await onAddTags(pendingTags)
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) return
        // 保存过程中不允许关掉，避免写到一半对话框就没了
        if (!saving) onClose()
      }}
    >
      <DialogContent
        className="sm:max-w-md"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          inputRef.current?.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>批量添加标签</DialogTitle>
          <DialogDescription>
            给选中的{' '}
            <span className="font-medium text-foreground">{count}</span>{' '}
            个书签添加标签。点已有标签可多选（再点一次取消），也可以输入新标签。
            已经有某个标签的书签只会补上缺的标签，其他内容不变。
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
          className="flex flex-col gap-2"
        >
          <Label htmlFor="bulk-tag-input">标签</Label>
          <Input
            ref={inputRef}
            id="bulk-tag-input"
            value={value}
            onChange={(event) => {
              setValue(event.target.value)
              setError(null)
            }}
            placeholder="输入新标签，或筛选已有标签"
            aria-invalid={error !== null}
            autoComplete="off"
            disabled={saving}
          />
          {error && (
            <p className="text-xs text-destructive" role="alert">
              {error}
            </p>
          )}

          {selectedTags.length > 0 && (
            <div className="flex max-h-24 flex-wrap items-center gap-1 overflow-y-auto">
              <span
                className="text-xs text-muted-foreground"
                aria-live="polite"
              >
                已选 {selectedTags.length} 个
              </span>
              {selectedTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  aria-label={`取消选择标签 ${tag}`}
                  title={`取消选择 ${tag}`}
                  className="inline-flex h-6 max-w-full cursor-pointer items-center gap-1 rounded-full bg-primary px-2 text-xs font-medium whitespace-nowrap text-primary-foreground transition-colors hover:bg-primary/80"
                >
                  {tag}
                  <X className="size-3" aria-hidden />
                </button>
              ))}
            </div>
          )}

          {suggestions.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <p className="text-xs text-muted-foreground">
                已有标签（点击多选）
              </p>
              {matches.length > 0 ? (
                <div
                  role="listbox"
                  aria-label="已有标签"
                  aria-multiselectable="true"
                  className="flex max-h-40 flex-wrap gap-1 overflow-y-auto"
                >
                  {matches.map(({ tag, existingCount }) => {
                    const selected = selectedSet.has(tag)
                    const alreadyOnAll = count > 0 && existingCount >= count
                    return (
                      <button
                        key={tag}
                        type="button"
                        role="option"
                        data-tag={tag}
                        aria-selected={selected}
                        disabled={alreadyOnAll || saving}
                        title={
                          alreadyOnAll
                            ? '选中的书签都已有这个标签'
                            : selected
                              ? `取消选择 "${tag}"`
                              : existingCount > 0
                                ? `${existingCount} 个书签已有这个标签，添加时会跳过`
                                : `选择标签 "${tag}"`
                        }
                        onClick={() => toggleTag(tag)}
                        className={cn(
                          'inline-flex h-6 max-w-full cursor-pointer items-center gap-1 rounded-full border border-transparent px-2 text-xs font-medium whitespace-nowrap transition-colors',
                          selected
                            ? 'bg-primary text-primary-foreground hover:bg-primary/80'
                            : alreadyOnAll
                              ? 'cursor-not-allowed bg-muted text-muted-foreground'
                              : 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
                        )}
                      >
                        {(selected || alreadyOnAll) && (
                          <Check className="size-3" aria-hidden />
                        )}
                        {tag}
                        {existingCount > 0 && !alreadyOnAll && (
                          <span
                            className={cn(
                              'text-[10px] tabular-nums',
                              selected
                                ? 'text-primary-foreground/70'
                                : 'text-muted-foreground',
                            )}
                          >
                            {existingCount}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  没有匹配的已有标签
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              还没有已有标签。输入新标签后按 Enter，或点下面的「添加新标签」。
            </p>
          )}

          {canCreateTypedTag && (
            <button
              type="button"
              onClick={addTypedTag}
              title="把输入内容作为新标签加入已选"
              className="inline-flex h-6 w-fit cursor-pointer items-center gap-1 rounded-full border border-dashed px-2 text-xs text-muted-foreground transition-colors hover:border-solid hover:bg-accent hover:text-foreground"
            >
              <Plus className="size-3" aria-hidden />
              添加新标签「{typedTag}」
            </button>
          )}

          <DialogFooter className="mt-1">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={saving}
            >
              取消
            </Button>
            <Button
              type="submit"
              disabled={saving || (pendingTags.length === 0 && !value.trim())}
            >
              {saving
                ? '添加中…'
                : pendingTags.length > 1
                  ? `添加 ${pendingTags.length} 个标签`
                  : '添加标签'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
