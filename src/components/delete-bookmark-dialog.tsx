import { useState } from 'react'
import { Trash2 } from 'lucide-react'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import type { BookmarkItem } from '@/lib/bookmarks'

interface DeleteBookmarkDialogProps {
  /** 待删除的书签，null 表示关闭 */
  bookmark: BookmarkItem | null
  onClose: () => void
  onConfirm: (bookmark: BookmarkItem) => Promise<void>
}

export function DeleteBookmarkDialog({
  bookmark,
  onClose,
  onConfirm,
}: DeleteBookmarkDialogProps) {
  const [deleting, setDeleting] = useState(false)

  const confirm = async () => {
    if (!bookmark) return
    setDeleting(true)
    try {
      await onConfirm(bookmark)
      onClose()
    } catch {
      // 失败原因已经由上层 toast 提示过了，保持对话框打开让用户重试
    } finally {
      setDeleting(false)
    }
  }

  return (
    <AlertDialog
      open={bookmark !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <Trash2 aria-hidden />
          </AlertDialogMedia>
          <AlertDialogTitle>
            删除书签「{bookmark?.cleanTitle || bookmark?.url}」？
          </AlertDialogTitle>
          <AlertDialogDescription>
            会把这个书签从浏览器里彻底删掉，
            <strong className="font-medium text-foreground">不可撤销</strong>。
            只想去掉标签的话，用卡片上标签丸的右键菜单。
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={deleting}
            onClick={(event) => {
              event.preventDefault()
              void confirm()
            }}
          >
            {deleting ? '删除中…' : '确认删除'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
