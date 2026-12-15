import { useCallback, useMemo, useState } from 'react'
import { toast } from 'sonner'

import { AppHeader } from '@/components/app-header'
import { BookmarkGrid } from '@/components/bookmark-grid'
import { DeleteTagDialog } from '@/components/delete-tag-dialog'
import { EditBookmarkDialog } from '@/components/edit-bookmark-dialog'
import { RenameTagDialog } from '@/components/rename-tag-dialog'
import { TagSidebar } from '@/components/tag-sidebar'
import { ResizableSidebarProvider } from '@/components/resizable-sidebar'
import { SettingsDialog } from '@/components/settings-dialog'
import { SidebarInset } from '@/components/ui/sidebar'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useBookmarks } from '@/hooks/use-bookmarks'
import { useSettings } from '@/hooks/use-settings'
import { useTheme } from '@/hooks/use-theme'
import {
  countTags,
  filterBookmarks,
  isBookmarksApiAvailable,
  UNTAGGED_TAG,
  type BookmarkItem,
} from '@/lib/bookmarks'

export function App() {
  const { theme, toggleTheme } = useTheme()
  const { settings, updateSetting } = useSettings()
  const {
    bookmarks,
    loading,
    error,
    renameBookmark,
    addTag,
    removeTag,
    renameTagGlobally,
    deleteTagGlobally,
  } = useBookmarks()

  // 多选标签；selectedTags=[] 表示「全部书签」
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [searchQuery, setSearchQuery] = useState('')

  const [editingBookmark, setEditingBookmark] = useState<BookmarkItem | null>(
    null,
  )
  const [renamingTag, setRenamingTag] = useState<string | null>(null)
  const [deletingTag, setDeletingTag] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)

  const tags = useMemo(() => countTags(bookmarks), [bookmarks])
  const untaggedCount = useMemo(
    () => bookmarks.filter((bookmark) => bookmark.tags.length === 0).length,
    [bookmarks],
  )

  const filtered = useMemo(
    () => filterBookmarks(bookmarks, { selectedTags, searchQuery }),
    [bookmarks, selectedTags, searchQuery],
  )

  /** 统一的错误提示包装 */
  const withErrorToast = useCallback(
    async (message: string, action: () => Promise<void>) => {
      try {
        await action()
      } catch (cause) {
        toast.error(
          `${message}：${cause instanceof Error ? cause.message : String(cause)}`,
        )
        throw cause
      }
    },
    [],
  )

  /** 点击左侧标签（支持 Ctrl / ⌘ 多选） */
  const handleSelectTag = useCallback((tag: string, multi: boolean) => {
    setSelectedTags((previous) => {
      if (tag === 'all') return []
      if (!multi) return [tag]
      return previous.includes(tag)
        ? previous.filter((current) => current !== tag)
        : [...previous, tag]
    })
    setSearchQuery('')
  }, [])

  /** 点击卡片上的标签丸 —— 等价于单选该标签 */
  const handleFilterTag = useCallback((tag: string) => {
    setSelectedTags([tag])
    setSearchQuery('')
  }, [])

  const handleSearchChange = useCallback((value: string) => {
    setSearchQuery(value)
  }, [])

  const handleAddTag = useCallback(
    (bookmark: BookmarkItem, tag: string) => {
      void withErrorToast(`给书签加标签失败`, () => addTag(bookmark, tag))
    },
    [addTag, withErrorToast],
  )

  const handleRemoveTag = useCallback(
    (bookmark: BookmarkItem, tag: string) => {
      void withErrorToast(`删除书签标签失败`, () => removeTag(bookmark, tag))
    },
    [removeTag, withErrorToast],
  )

  const handleRenameTag = useCallback(
    async (oldTag: string, newTag: string) => {
      await withErrorToast(`重命名标签失败`, () =>
        renameTagGlobally(oldTag, newTag),
      )
      // 当前筛选的正好是被改名的标签，同步更新筛选条件
      setSelectedTags((previous) =>
        previous.map((tag) => (tag === oldTag ? newTag : tag)),
      )
      toast.success(`已把 ${oldTag} 重命名为 ${newTag}`)
    },
    [renameTagGlobally, withErrorToast],
  )

  const handleDeleteTag = useCallback(
    async (tag: string) => {
      await withErrorToast(`删除标签失败`, () => deleteTagGlobally(tag))
      setSelectedTags((previous) => previous.filter((item) => item !== tag))
      toast.success(`已删除标签 ${tag}`)
    },
    [deleteTagGlobally, withErrorToast],
  )

  const contentTitle = searchQuery.trim()
    ? `搜索结果: "${searchQuery}"`
    : selectedTags.length === 0
      ? '全部书签'
      : `标签: ${selectedTags
          .map((tag) => (tag === UNTAGGED_TAG ? '无标签' : tag))
          .join(', ')}`

  const affectedCount = useMemo(() => {
    if (!deletingTag) return 0
    return (
      tags.find((entry) => entry.tag === deletingTag)?.count ?? 0
    )
  }, [deletingTag, tags])

  const renamingTagCount = useMemo(() => {
    if (!renamingTag) return 0
    return tags.find((entry) => entry.tag === renamingTag)?.count ?? 0
  }, [renamingTag, tags])

  return (
    <TooltipProvider>
      <ResizableSidebarProvider className="h-svh">
        <TagSidebar
          total={bookmarks.length}
          untaggedCount={untaggedCount}
          tags={tags}
          selectedTags={selectedTags}
          showTagInitials={settings.showTagInitials}
          onSelectTag={handleSelectTag}
          onRenameTag={setRenamingTag}
          onDeleteTag={setDeletingTag}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        <SidebarInset className="min-w-0 overflow-hidden">
          <AppHeader
            theme={theme}
            onToggleTheme={toggleTheme}
            searchQuery={searchQuery}
            onSearchChange={handleSearchChange}
          />

          {!isBookmarksApiAvailable && (
            <p className="border-b bg-muted px-5 py-2 text-xs text-muted-foreground">
              当前不在 Chrome 扩展环境里，读不到书签数据。请在{' '}
              <code>chrome://extensions</code> 里加载 <code>dist</code> 再试。
            </p>
          )}

          <div className="flex items-baseline justify-between gap-4 px-5 pt-4 pb-3">
            <h2 className="truncate text-sm font-medium">{contentTitle}</h2>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {filtered.length} 个书签
            </span>
          </div>

          {/* @container：卡片列的断点跟着「内容区宽度」走，而不是视口宽度
              —— 侧栏是能拖着改宽度的 */}
          <div
            data-slot="bookmark-scroller"
            className="@container min-h-0 flex-1 overflow-y-auto px-5 pb-4"
          >
            {error && (
              <p className="mb-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                读取书签失败：{error}
              </p>
            )}

            {loading ? (
              <p className="py-16 text-center text-sm text-muted-foreground">
                正在读取书签…
              </p>
            ) : (
              <BookmarkGrid
                items={filtered}
                tagSuggestions={tags.map((entry) => entry.tag)}
                emptyHint={
                  searchQuery.trim() || selectedTags.length > 0
                    ? '没有匹配的书签'
                    : '📚 暂无书签'
                }
                openInNewTab={settings.openInNewTab}
                // 筛选条件变了就把无限滚动重置回第一屏
                resetKey={`${selectedTags.join('\u0000')}\u0000${searchQuery}`}
                onFilterTag={handleFilterTag}
                onRemoveTag={handleRemoveTag}
                onAddTag={handleAddTag}
                onRename={setEditingBookmark}
              />
            )}
          </div>
        </SidebarInset>

        <EditBookmarkDialog
          key={editingBookmark?.id ?? 'closed'}
          bookmark={editingBookmark}
          onClose={() => setEditingBookmark(null)}
          onSave={renameBookmark}
        />

        <RenameTagDialog
          key={renamingTag ?? 'closed'}
          tag={renamingTag}
          affectedCount={renamingTagCount}
          onClose={() => setRenamingTag(null)}
          onRename={handleRenameTag}
        />

        <DeleteTagDialog
          tag={deletingTag}
          affectedCount={affectedCount}
          onClose={() => setDeletingTag(null)}
          onConfirm={handleDeleteTag}
        />

        <SettingsDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          settings={settings}
          onChange={updateSetting}
        />

        <Toaster theme={theme} position="bottom-right" />
      </ResizableSidebarProvider>
    </TooltipProvider>
  )
}

export default App
