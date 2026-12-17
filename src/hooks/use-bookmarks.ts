import { useCallback, useEffect, useState } from 'react'

import {
  type BookmarkItem,
  formatTitle,
  loadBookmarks,
  removeBookmark,
  subscribeToBookmarkChanges,
  updateBookmark,
} from '@/lib/bookmarks'

/** chrome 事件经常连续触发（比如批量改标题），合并成一次重载 */
const RELOAD_DEBOUNCE_MS = 80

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
    renameTagGlobally,
    deleteTagGlobally,
  }
}
