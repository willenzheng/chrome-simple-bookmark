import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'

import { AppHeader } from '@/components/app-header'
import { BookmarkGrid } from '@/components/bookmark-grid'
import { BulkSelectionBar } from '@/components/bulk-selection-bar'
import { BulkTagDialog } from '@/components/bulk-tag-dialog'
import { DeleteBookmarkDialog } from '@/components/delete-bookmark-dialog'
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
import { useSessionViewState } from '@/hooks/use-session-view-state'
import { useSettings } from '@/hooks/use-settings'
import { useTheme } from '@/hooks/use-theme'
import {
  countTags,
  filterBookmarks,
  isBookmarksApiAvailable,
  shuffleList,
  UNTAGGED_TAG,
  type BookmarkItem,
} from '@/lib/bookmarks'

export function App() {
  const { theme, resolvedTheme, setTheme } = useTheme()
  const { settings, updateSetting } = useSettings()
  const {
    bookmarks,
    loading: bookmarksLoading,
    error,
    editBookmark,
    deleteBookmark,
    addTag,
    removeTag,
    addTagToBookmarks,
    renameTagGlobally,
    deleteTagGlobally,
  } = useBookmarks()

  // 多选标签（selectedTags=[] 表示「全部书签」）、搜索词和滚动位置
  // 只在本次浏览器会话里记住（chrome.storage.session），
  // 新标签页 / 刷新后恢复，浏览器重启后自动清空。
  const {
    ready: sessionViewReady,
    selectedTags,
    setSelectedTags,
    searchQuery,
    setSearchQuery,
    initialScrollTop,
    rememberScrollTop,
  } = useSessionViewState()
  const loading = bookmarksLoading || !sessionViewReady

  // 批量选择：selecting 是模式开关，selectedIds 是已选书签的 id
  const [selecting, setSelecting] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [bulkTagDialogOpen, setBulkTagDialogOpen] = useState(false)

  const [editingBookmark, setEditingBookmark] = useState<BookmarkItem | null>(
    null,
  )
  const [renamingTag, setRenamingTag] = useState<string | null>(null)
  const [deletingTag, setDeletingTag] = useState<string | null>(null)
  const [deletingBookmark, setDeletingBookmark] =
    useState<BookmarkItem | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  /** 顶栏「随机排序」点下时记下的当前结果顺序；null 表示浏览器原顺序 */
  const [shuffledIds, setShuffledIds] = useState<string[] | null>(null)

  const tags = useMemo(() => countTags(bookmarks), [bookmarks])
  const untaggedCount = useMemo(
    () => bookmarks.filter((bookmark) => bookmark.tags.length === 0).length,
    [bookmarks],
  )

  const filtered = useMemo(
    () => filterBookmarks(bookmarks, { selectedTags, searchQuery }),
    [bookmarks, selectedTags, searchQuery],
  )

  // 把「随机排序」记下的 id 顺序套在当前筛选结果上；筛选结果本身变了，
  // id 不再匹配的书签保持原顺序跟在后面
  const orderedFiltered = useMemo(() => {
    if (!shuffledIds) return filtered
    const rank = new Map(shuffledIds.map((id, index) => [id, index]))
    return [...filtered].sort(
      (a, b) =>
        (rank.get(a.id) ?? Number.POSITIVE_INFINITY) -
        (rank.get(b.id) ?? Number.POSITIVE_INFINITY),
    )
  }, [filtered, shuffledIds])

  const filterKey = `${selectedTags.join('\u0000')}\u0000${searchQuery}`

  // 筛选 / 搜索条件变了就清空已选：旧选择里有些书签可能已经看不到了
  const [lastFilterKey, setLastFilterKey] = useState(filterKey)
  if (lastFilterKey !== filterKey) {
    setLastFilterKey(filterKey)
    if (shuffledIds) setShuffledIds(null)
    if (selectedIds.size > 0) setSelectedIds(new Set())
    if (bulkTagDialogOpen) setBulkTagDialogOpen(false)
  }

  const selectedBookmarks = useMemo(
    () => orderedFiltered.filter((bookmark) => selectedIds.has(bookmark.id)),
    [orderedFiltered, selectedIds],
  )
  const allSelected =
    orderedFiltered.length > 0 &&
    orderedFiltered.every((bookmark) => selectedIds.has(bookmark.id))

  /** 批量加标签对话框里的已有标签建议（附带已选书签里有几个已经带它） */
  const bulkTagSuggestions = useMemo(() => {
    const existingCounts = new Map<string, number>()
    for (const bookmark of selectedBookmarks) {
      for (const tag of bookmark.tags) {
        existingCounts.set(tag, (existingCounts.get(tag) ?? 0) + 1)
      }
    }
    return tags.map(({ tag }) => ({
      tag,
      existingCount: existingCounts.get(tag) ?? 0,
    }))
  }, [selectedBookmarks, tags])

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

  /** 点击左侧标签（支持 Ctrl / ⌘ 多选；再次点击已选中的标签即取消选择） */
  const handleSelectTag = useCallback((tag: string, multi: boolean) => {
    setSelectedTags((previous) => {
      if (tag === 'all') return []
      if (previous.includes(tag)) {
        return previous.filter((current) => current !== tag)
      }
      return multi ? [...previous, tag] : [tag]
    })
    setSearchQuery('')
  }, [setSearchQuery, setSelectedTags])

  /** 点击卡片上的标签丸 —— 等价于单选该标签 */
  const handleFilterTag = useCallback((tag: string) => {
    setSelectedTags([tag])
    setSearchQuery('')
  }, [setSearchQuery, setSelectedTags])

  const handleSearchChange = useCallback((value: string) => {
    setSearchQuery(value)
    // 搜索是全局的：开始搜索就清掉标签选择，
    // 否则侧栏会高亮着一个已经不起作用的标签（和「点标签清空搜索」对称）
    if (value.trim()) setSelectedTags([])
  }, [setSearchQuery, setSelectedTags])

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
    [renameTagGlobally, setSelectedTags, withErrorToast],
  )

  const handleDeleteBookmark = useCallback(
    async (bookmark: BookmarkItem) => {
      await withErrorToast('删除书签失败', () => deleteBookmark(bookmark))
      toast.success(
        `已删除书签「${bookmark.cleanTitle || bookmark.url}」`,
      )
    },
    [deleteBookmark, withErrorToast],
  )

  const handleDeleteTag = useCallback(
    async (tag: string) => {
      await withErrorToast(`删除标签失败`, () => deleteTagGlobally(tag))
      setSelectedTags((previous) => previous.filter((item) => item !== tag))
      toast.success(`已删除标签 ${tag}`)
    },
    [deleteTagGlobally, setSelectedTags, withErrorToast],
  )

  const startSelecting = useCallback((bookmark: BookmarkItem) => {
    setSelectedIds(new Set([bookmark.id]))
    setSelecting(true)
  }, [])

  /** 顶栏「随机排序」：把当前筛选 / 搜索结果随机打乱一次 */
  const handleShuffle = useCallback(() => {
    setShuffledIds((previous) => {
      const ids = filtered.map((bookmark) => bookmark.id)
      const next = shuffleList(ids)
      const before = previous ?? ids
      if (
        next.length > 1 &&
        next.every((id, index) => id === before[index])
      ) {
        // 洗牌结果和当前顺序一样（短列表概率不低）：交换前两个，保证点了有变化
        ;[next[0], next[1]] = [next[1], next[0]]
      }
      return next
    })
  }, [filtered])

  const handleToggleSelect = useCallback((bookmark: BookmarkItem) => {
    setSelectedIds((previous) => {
      const next = new Set(previous)
      if (next.has(bookmark.id)) next.delete(bookmark.id)
      else next.add(bookmark.id)
      return next
    })
  }, [])

  /** 拖动选择时把一张卡片设为明确的选中 / 未选中状态 */
  const handleSetSelected = useCallback(
    (bookmark: BookmarkItem, selected: boolean) => {
      setSelectedIds((previous) => {
        if (previous.has(bookmark.id) === selected) return previous
        const next = new Set(previous)
        if (selected) next.add(bookmark.id)
        else next.delete(bookmark.id)
        return next
      })
    },
    [],
  )

  const handleToggleSelectAll = useCallback(() => {
    setSelectedIds((previous) => {
      if (orderedFiltered.length === 0) return previous
      if (orderedFiltered.every((bookmark) => previous.has(bookmark.id))) {
        return new Set()
      }
      return new Set(orderedFiltered.map((bookmark) => bookmark.id))
    })
  }, [orderedFiltered])

  const exitSelecting = useCallback(() => {
    setSelecting(false)
    setSelectedIds(new Set())
    setBulkTagDialogOpen(false)
  }, [])

  /** 把选中的标签都加到选中的书签上（每个书签已有某个标签就跳过那个） */
  const handleBulkAddTags = useCallback(
    async (tags: string[]) => {
      const targets = selectedBookmarks
      if (targets.length === 0 || tags.length === 0) return

      const result = await addTagToBookmarks(targets, tags)
      if (tags.length === 1) {
        const tag = tags[0]
        if (result.updated === 0) {
          toast.info(`这 ${targets.length} 个书签都已有标签 #${tag} 了`)
        } else if (result.skipped > 0) {
          toast.success(
            `已给 ${result.updated} 个书签添加标签 #${tag}（${result.skipped} 个已有该标签）`,
          )
        } else {
          toast.success(`已给 ${result.updated} 个书签添加标签 #${tag}`)
        }
      } else {
        const tagText = tags.map((tag) => `#${tag}`).join(' ')
        if (result.updated === 0) {
          toast.info(`这 ${targets.length} 个书签都已有这些标签：${tagText}`)
        } else if (result.skipped > 0) {
          toast.success(
            `已给 ${result.updated} 个书签添加标签：${tagText}（${result.skipped} 个已有全部所选标签）`,
          )
        } else {
          toast.success(`已给 ${result.updated} 个书签添加标签：${tagText}`)
        }
      }

      exitSelecting()
    },
    [addTagToBookmarks, exitSelecting, selectedBookmarks],
  )

  // 批量选择模式下按 Esc 退出（打开着的对话框 / 菜单优先处理自己的 Esc）
  useEffect(() => {
    if (!selecting) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (
        document.querySelector(
          '[role="dialog"], [role="alertdialog"], [role="menu"]',
        )
      ) {
        return
      }
      setSelecting(false)
      setSelectedIds(new Set())
      setBulkTagDialogOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [selecting])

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
            title={contentTitle}
            count={filtered.length}
            onClearFilter={
              selectedTags.length > 0 ? () => setSelectedTags([]) : undefined
            }
            onShuffle={filtered.length > 1 ? handleShuffle : undefined}
            searchQuery={searchQuery}
            onSearchChange={handleSearchChange}
          />

          {!isBookmarksApiAvailable && (
            <p className="border-b bg-muted px-5 py-2 text-xs text-muted-foreground">
              当前不在 Chrome 扩展环境里，读不到书签数据。请在{' '}
              <code>chrome://extensions</code> 里加载 <code>dist</code> 再试。
            </p>
          )}

          {selecting && (
            <div className="px-5 pt-3 pb-3">
              <BulkSelectionBar
                selectedCount={selectedBookmarks.length}
                totalCount={orderedFiltered.length}
                allSelected={allSelected}
                onToggleAll={handleToggleSelectAll}
                onAddTag={() => setBulkTagDialogOpen(true)}
                onCancel={exitSelecting}
              />
            </div>
          )}

          {/* @container：卡片列的断点跟着「内容区宽度」走，而不是视口宽度
              —— 侧栏是能拖着改宽度的 */}
          <div
            data-slot="bookmark-scroller"
            className="@container min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-4"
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
                items={orderedFiltered}
                tagSuggestions={tags.map((entry) => entry.tag)}
                emptyHint={
                  searchQuery.trim() || selectedTags.length > 0
                    ? '没有匹配的书签'
                    : '📚 暂无书签'
                }
                openInNewTab={settings.openInNewTab}
                showFolderPath={settings.showFolderPath}
                // 筛选条件变了就把无限滚动重置回第一屏
                resetKey={filterKey}
                initialScrollTop={initialScrollTop}
                onScrollTopChange={rememberScrollTop}
                onFilterTag={handleFilterTag}
                onRemoveTag={handleRemoveTag}
                onAddTag={handleAddTag}
                onStartSelecting={selecting ? undefined : startSelecting}
                onEdit={setEditingBookmark}
                onDelete={setDeletingBookmark}
                selectable={selecting}
                selectedIds={selectedIds}
                onToggleSelect={handleToggleSelect}
                onSetSelected={handleSetSelected}
              />
            )}
          </div>
        </SidebarInset>

        <EditBookmarkDialog
          key={editingBookmark?.id ?? 'closed'}
          bookmark={editingBookmark}
          onClose={() => setEditingBookmark(null)}
          onSave={editBookmark}
        />

        <RenameTagDialog
          key={renamingTag ?? 'closed'}
          tag={renamingTag}
          affectedCount={renamingTagCount}
          onClose={() => setRenamingTag(null)}
          onRename={handleRenameTag}
        />

        <DeleteBookmarkDialog
          key={deletingBookmark?.id ?? 'closed'}
          bookmark={deletingBookmark}
          onClose={() => setDeletingBookmark(null)}
          onConfirm={handleDeleteBookmark}
        />

        <DeleteTagDialog
          tag={deletingTag}
          affectedCount={affectedCount}
          onClose={() => setDeletingTag(null)}
          onConfirm={handleDeleteTag}
        />

        <BulkTagDialog
          key={bulkTagDialogOpen ? 'open' : 'closed'}
          open={bulkTagDialogOpen}
          count={selectedBookmarks.length}
          suggestions={bulkTagSuggestions}
          onClose={() => setBulkTagDialogOpen(false)}
          onAddTags={handleBulkAddTags}
        />

        <SettingsDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          theme={theme}
          onThemeChange={setTheme}
          settings={settings}
          onChange={updateSetting}
        />

        <Toaster theme={resolvedTheme} position="bottom-right" />
      </ResizableSidebarProvider>
    </TooltipProvider>
  )
}

export default App
