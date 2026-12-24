import { useCallback, useEffect, useState } from 'react'

import {
  type BookmarkItem,
  formatTitle,
  loadBookmarks,
  normalizeTagInput,
  removeBookmark,
  subscribeToBookmarkChanges,
  updateBookmark,
} from '@/lib/bookmarks'

/** chrome 事件经常连续触发（比如批量改标题），合并成一次重载 */
const RELOAD_DEBOUNCE_MS = 80

export interface BulkAddTagResult {
  /** 标题被修改的书签数 */
  updated: number
  /** 已经包含全部所选标签、标题没变的书签数 */
  skipped: number
  /** 实际新增的「书签 × 标签」数量 */
  added: number
}

export function useBookmarks() {
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      setBookmarks(await loadBookmarks())
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()

    let timer: ReturnType<typeof setTimeout> | undefined
    const scheduleReload = () => {
      clearTimeout(timer)
      timer = setTimeout(() => void reload(), RELOAD_DEBOUNCE_MS)
    }

    const unsubscribe = subscribeToBookmarkChanges(scheduleReload)

    return () => {
      clearTimeout(timer)
      unsubscribe()
    }
  }, [reload])

  /** 编辑名称和网址：直接写回浏览器，然后重载 */
  const editBookmark = useCallback(
    async (id: string, title: string, url: string) => {
      await updateBookmark(id, { title, url })
      await reload()
    },
    [reload],
  )

  /** 把某个书签的标签整体替换成 tags，写回浏览器后重载 */
  const setBookmarkTags = useCallback(
    async (bookmark: BookmarkItem, tags: string[]) => {
      const nextTitle = formatTitle(bookmark.cleanTitle, tags)
      if (nextTitle === bookmark.title) return
      await updateBookmark(bookmark.id, { title: nextTitle })
      await reload()
    },
    [reload],
  )

  const addTag = useCallback(
    async (bookmark: BookmarkItem, tag: string) => {
      if (bookmark.tags.includes(tag)) return
      await setBookmarkTags(bookmark, [...bookmark.tags, tag])
    },
    [setBookmarkTags],
  )

  const removeTag = useCallback(
    async (bookmark: BookmarkItem, tag: string) => {
      if (!bookmark.tags.includes(tag)) return
      await setBookmarkTags(
        bookmark,
        bookmark.tags.filter((current) => current !== tag),
      )
    },
    [setBookmarkTags],
  )

  /**
   * 给多个书签批量加标签：每个书签只补上它还没有的那些标签，
   * 一个都不缺的不改标题。所有书签并行写回，全部结束后只 reload 一次。
   * 个别书签失败不会中断其他书签；全部处理完再把失败抛给调用方重试。
   */
  const addTagToBookmarks = useCallback(
    async (
      targets: readonly BookmarkItem[],
      rawTags: readonly string[],
    ): Promise<BulkAddTagResult> => {
      const tags = [
        ...new Set(
          rawTags.map((tag) => normalizeTagInput(tag)).filter(Boolean),
        ),
      ]
      if (tags.length === 0) throw new Error('标签名不能为空')
      for (const tag of tags) {
        if (/[#\s]/.test(tag)) throw new Error('标签名不能包含空白或 #')
      }

      const pending = targets
        .map((bookmark) => ({
          bookmark,
          missing: tags.filter((tag) => !bookmark.tags.includes(tag)),
        }))
        .filter((entry) => entry.missing.length > 0)

      const results = await Promise.allSettled(
        pending.map(({ bookmark, missing }) =>
          updateBookmark(bookmark.id, {
            title: formatTitle(bookmark.cleanTitle, [
              ...bookmark.tags,
              ...missing,
            ]),
          }),
        ),
      )
      if (pending.length > 0) await reload()

      const failed = results.filter(
        (result): result is PromiseRejectedResult =>
          result.status === 'rejected',
      )
      if (failed.length > 0) {
        const reason = failed[0].reason
        throw new Error(
          `${failed.length} 个书签更新失败：${
            reason instanceof Error ? reason.message : String(reason)
          }`,
        )
      }

      return {
        updated: pending.length,
        skipped: targets.length - pending.length,
        added: pending.reduce((total, entry) => total + entry.missing.length, 0),
      }
    },
    [reload],
  )

  /** 全局重命名标签：所有带该标签的书签一起改 */
  const renameTagGlobally = useCallback(
    async (oldTag: string, newTag: string) => {
      if (oldTag === newTag) return
      const affected = bookmarks.filter((bookmark) =>
        bookmark.tags.includes(oldTag),
      )
      await Promise.all(
        affected.map((bookmark) => {
          const tags = [
            ...new Set(
              bookmark.tags.map((tag) => (tag === oldTag ? newTag : tag)),
            ),
          ]
          return updateBookmark(bookmark.id, {
            title: formatTitle(bookmark.cleanTitle, tags),
          })
        }),
      )
      await reload()
    },
    [bookmarks, reload],
  )

  /** 全局删除标签：只从标题里移除标签，不删书签本身 */
  const deleteTagGlobally = useCallback(
    async (tag: string) => {
      const affected = bookmarks.filter((bookmark) =>
        bookmark.tags.includes(tag),
      )
      await Promise.all(
        affected.map((bookmark) =>
          updateBookmark(bookmark.id, {
            title: formatTitle(
              bookmark.cleanTitle,
              bookmark.tags.filter((current) => current !== tag),
            ),
          }),
        ),
      )
      await reload()
    },
    [bookmarks, reload],
  )

  /** 彻底删掉一个书签（整个条目从浏览器里移除，不可撤销） */
  const deleteBookmark = useCallback(
    async (bookmark: BookmarkItem) => {
      await removeBookmark(bookmark.id)
      await reload()
    },
    [reload],
  )

  return {
    bookmarks,
    loading,
    error,
    reload,
    editBookmark,
    deleteBookmark,
    addTag,
    removeTag,
    addTagToBookmarks,
    renameTagGlobally,
    deleteTagGlobally,
  }
}
