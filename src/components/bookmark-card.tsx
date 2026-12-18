import { Check, Copy, ExternalLink, Folder, Pencil, Trash2 } from 'lucide-react'
import { type MouseEvent, useState } from 'react'
import { toast } from 'sonner'

import { TagInput } from '@/components/tag-input'
import { Badge } from '@/components/ui/badge'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import type { BookmarkItem } from '@/lib/bookmarks'

interface BookmarkCardProps {
  bookmark: BookmarkItem
  /** 全部已有标签，用于标签补全 */
  tagSuggestions: string[]
  /** 点击时在新标签页打开（设置项） */
  openInNewTab: boolean
  /** 是否显示所在文件夹路径（设置项） */
  showFolderPath: boolean
  onEdit: (bookmark: BookmarkItem) => void
  onDelete: (bookmark: BookmarkItem) => void
  onFilterTag: (tag: string) => void
  onRemoveTag: (bookmark: BookmarkItem, tag: string) => void
  onAddTag: (bookmark: BookmarkItem, tag: string) => void
}

export function BookmarkCard({
  bookmark,
  tagSuggestions,
  openInNewTab,
  showFolderPath,
  onEdit,
  onDelete,
  onFilterTag,
  onRemoveTag,
  onAddTag,
}: BookmarkCardProps) {
  const [copied, setCopied] = useState(false)

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(bookmark.url)
      setCopied(true)
      toast.success('已复制网址')
      setTimeout(() => setCopied(false), 1200)
    } catch {
      toast.error('复制失败，请手动选中网址复制')
    }
  }

  /**
   * 右键菜单里的「新标签页打开」：
   * 不管设置项「点击书签时在新标签页打开」是什么，这里都强制开新标签页。
   */
  const handleOpenInNewTab = () => {
    window.open(bookmark.url, '_blank', 'noopener,noreferrer')
  }

  /**
   * 点卡片空白处也能跳转。
   *
   * 两处需要排除：
   *  1. 标签、输入框、标题链接这些交互元素，交给它们自己处理
   *  2. 右键菜单和弹层虽然被 portal 到了 <body>，但在 React 树里仍然挂在
   *     卡片下面，点击事件会照样冒泡过来 —— 用 DOM 包含关系把它们挡掉
   */
  const handleCardClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement
    if (!event.currentTarget.contains(target)) return
    if (target.closest('button, a, input, [role="button"]')) return

    // 拖选文字时不跳走
    const selection = window.getSelection()
    if (selection && selection.toString().length > 0) return

    if (openInNewTab) {
      window.open(bookmark.url, '_blank', 'noopener,noreferrer')
    } else {
      window.location.assign(bookmark.url)
    }
  }

  const folderPathText = bookmark.folderPath.join(' / ')

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          onClick={handleCardClick}
          className="flex cursor-pointer flex-col gap-2 rounded-xl border bg-card p-3 text-card-foreground transition-[box-shadow,transform,background-color] duration-150 ease-out hover:shadow-md card-pressed:scale-[0.98] card-pressed:bg-muted card-pressed:shadow-sm"
        >
          <a
            href={bookmark.url}
            title={bookmark.cleanTitle}
            target={openInNewTab ? '_blank' : undefined}
            rel={openInNewTab ? 'noreferrer' : undefined}
            className="text-sm leading-snug font-medium break-words"
          >
            {bookmark.cleanTitle || '（无标题）'}
          </a>

          <div className="flex flex-wrap items-center gap-1">
            {bookmark.tags.map((tag) => (
              <ContextMenu key={tag}>
                <ContextMenuTrigger asChild>
                  {/* stopPropagation 让右键菜单只开标签这一个，不连带开卡片的 */}
                  <Badge
                    variant="secondary"
                    onContextMenu={(event) => event.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onFilterTag(tag)}
                      title="点击筛选此标签，右键可删除"
                      className="cursor-pointer hover:underline"
                    >
                      {tag}
                    </button>
                  </Badge>
                </ContextMenuTrigger>
                <ContextMenuContent className="w-40">
                  <ContextMenuItem
                    variant="destructive"
                    onSelect={() => onRemoveTag(bookmark, tag)}
                  >
                    <Trash2 aria-hidden />
                    删除标签
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
            ))}

            <TagInput
              suggestions={tagSuggestions}
              taken={bookmark.tags}
              onCommit={(tag) => onAddTag(bookmark, tag)}
            />
          </div>

          <div className="flex min-w-0 flex-col gap-1">
            <div
              className="text-xs leading-snug break-all text-muted-foreground"
              title={bookmark.url}
            >
              {bookmark.url}
            </div>

            {showFolderPath && bookmark.folderPath.length > 0 && (
              <div
                className="flex min-w-0 items-start gap-1 text-xs leading-snug text-muted-foreground"
                title={`所在文件夹：${folderPathText}`}
              >
                <Folder aria-hidden className="mt-0.5 size-3 shrink-0" />
                <span className="sr-only">所在文件夹：</span>
                <span className="line-clamp-2 min-w-0 break-words">
                  {folderPathText}
                </span>
              </div>
            )}
          </div>
        </div>
      </ContextMenuTrigger>

      <ContextMenuContent className="max-w-96">
        <ContextMenuItem onSelect={handleOpenInNewTab}>
          <ExternalLink aria-hidden />
          新标签页打开
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => onEdit(bookmark)}>
          <Pencil aria-hidden />
          编辑书签
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => void copyUrl()}>
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          复制网址
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          variant="destructive"
          onSelect={() => onDelete(bookmark)}
        >
          <Trash2 aria-hidden />
          删除书签
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}
