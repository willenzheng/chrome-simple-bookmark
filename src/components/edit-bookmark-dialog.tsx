import { useRef, useState } from 'react'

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
import type { BookmarkItem } from '@/lib/bookmarks'

interface EditBookmarkDialogProps {
  bookmark: BookmarkItem | null
  onClose: () => void
  onSave: (id: string, title: string) => Promise<void>
}

/**
 * 每次打开都是重新挂载（父级用 key 控制），
 * 所以初始值直接取自 props，不需要用 effect 同步。
 */
export function EditBookmarkDialog({
  bookmark,
  onClose,
  onSave,
}: EditBookmarkDialogProps) {
  const [title, setTitle] = useState(bookmark?.title ?? '')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const submit = async () => {
    if (!bookmark) return

    const nextTitle = title.trim()
    if (!nextTitle) {
      setError('书签名称不能为空')
      return
    }
    if (nextTitle === bookmark.title) {
      onClose()
      return
    }

    setSaving(true)
    try {
      await onSave(bookmark.id, nextTitle)
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={bookmark !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        className="sm:max-w-md"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          inputRef.current?.select()
        }}
      >
        <DialogHeader>
          <DialogTitle>编辑书签名称</DialogTitle>
          <DialogDescription>
            在书签名后加{' '}
            <span className="font-mono text-foreground">#标签</span>{' '}
            即可添加标签，例如：Google #搜索 #工具
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
          className="flex flex-col gap-2"
        >
          <Label htmlFor="edit-bookmark-title" className="sr-only">
            书签名称
          </Label>
          <Input
            ref={inputRef}
            id="edit-bookmark-title"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value)
              setError(null)
            }}
            placeholder="输入新的书签名称"
            aria-invalid={error !== null}
            autoComplete="off"
          />
          {error && (
            <p className="text-xs text-destructive" role="alert">
              {error}
            </p>
          )}

          <DialogFooter className="mt-1">
            <Button type="button" variant="outline" onClick={onClose}>
              取消
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? '保存中…' : '保存'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
