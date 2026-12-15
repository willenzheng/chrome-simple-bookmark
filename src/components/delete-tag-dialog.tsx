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

interface DeleteTagDialogProps {
  /** 待删除的标签，null 表示关闭 */
  tag: string | null
  affectedCount: number
  onClose: () => void
  onConfirm: (tag: string) => Promise<void>
}

export function DeleteTagDialog({
  tag,
  affectedCount,
  onClose,
  onConfirm,
}: DeleteTagDialogProps) {
  const [deleting, setDeleting] = useState(false)

  const confirm = async () => {
    if (!tag) return
    setDeleting(true)
    try {
      await onConfirm(tag)
      onClose()
    } finally {
      setDeleting(false)
    }
  }

  return (
    <AlertDialog
      open={tag !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <Trash2 aria-hidden />
          </AlertDialogMedia>
          <AlertDialogTitle>删除标签 {tag}？</AlertDialogTitle>
          <AlertDialogDescription>
            这会从 {affectedCount} 个书签的标题里移除该标签，书签本身不会被删除。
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
