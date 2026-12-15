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
import { normalizeTagInput } from '@/lib/bookmarks'

interface RenameTagDialogProps {
  /** 待重命名的标签，null 表示关闭 */
  tag: string | null
  /** 受影响的标签数量，用于提示 */
  affectedCount: number
  onClose: () => void
  onRename: (oldTag: string, newTag: string) => Promise<void>
}

/** 同 EditBookmarkDialog：靠父级 key 重新挂载来重置状态 */
export function RenameTagDialog({
  tag,
  affectedCount,
  onClose,
  onRename,
}: RenameTagDialogProps) {
  const [value, setValue] = useState(tag ?? '')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const submit = async () => {
    if (!tag) return

    const nextTag = normalizeTagInput(value)
    if (!nextTag) {
      setError('标签名不能为空')
      return
    }
    if (nextTag === tag) {
      onClose()
      return
    }

    setSaving(true)
    try {
      await onRename(tag, nextTag)
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={tag !== null}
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
          <DialogTitle>重命名标签</DialogTitle>
          <DialogDescription>
            把 <span className="font-mono text-foreground">{tag}</span>{' '}
            重命名，会影响 {affectedCount} 个书签的标题。
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
          className="flex flex-col gap-2"
        >
          <Label htmlFor="rename-tag-input" className="sr-only">
            新标签名
          </Label>
          <Input
            ref={inputRef}
            id="rename-tag-input"
            value={value}
            onChange={(event) => {
              setValue(event.target.value)
              setError(null)
            }}
            placeholder="输入新的标签名"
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
              {saving ? '保存中…' : '重命名'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
