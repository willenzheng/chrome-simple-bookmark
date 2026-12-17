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
import { normalizeBookmarkUrl, type BookmarkItem } from '@/lib/bookmarks'

interface EditBookmarkDialogProps {
  bookmark: BookmarkItem | null
  onClose: () => void
  onSave: (id: string, title: string, url: string) => Promise<void>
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
  const [url, setUrl] = useState(bookmark?.url ?? '')
  const [titleError, setTitleError] = useState<string | null>(null)
  const [urlError, setUrlError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const submit = async () => {
    if (!bookmark) return

    const nextTitle = title.trim()
    if (!nextTitle) {
      setTitleError('书签名称不能为空')
      return
    }

    const rawUrl = url.trim()
    let nextUrl: string
    if (rawUrl === bookmark.url) {
      nextUrl = bookmark.url
    } else {
      const normalized = normalizeBookmarkUrl(rawUrl)
      if (!normalized) {
        setUrlError('请输入有效的网址，例如 https://example.com')
        return
      }
      nextUrl = normalized
    }

    if (nextTitle === bookmark.title && nextUrl === bookmark.url) {
      onClose()
      return
    }

    setSaving(true)
    try {
      await onSave(bookmark.id, nextTitle, nextUrl)
      onClose()
    } catch (cause) {
      setTitleError(cause instanceof Error ? cause.message : String(cause))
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
          <DialogTitle>编辑书签</DialogTitle>
          <DialogDescription>
            在书签名后加{' '}
            <span className="font-mono text-foreground">#标签</span>{' '}
            即可添加标签，例如：Google #搜索 #工具。也可以在这里修改网址。
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
          className="flex flex-col gap-3"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-bookmark-title">书签名称</Label>
            <Input
              ref={inputRef}
              id="edit-bookmark-title"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value)
                setTitleError(null)
              }}
              placeholder="输入新的书签名称"
              aria-invalid={titleError !== null}
              autoComplete="off"
            />
            {titleError && (
              <p className="text-xs text-destructive" role="alert">
                {titleError}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-bookmark-url">网址</Label>
            <Input
              id="edit-bookmark-url"
              type="text"
              inputMode="url"
              value={url}
              onChange={(event) => {
                setUrl(event.target.value)
                setUrlError(null)
              }}
              placeholder="https://example.com"
              aria-invalid={urlError !== null}
              autoComplete="off"
              spellCheck={false}
            />
            {urlError && (
              <p className="text-xs text-destructive" role="alert">
                {urlError}
              </p>
            )}
          </div>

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
