import { useCallback, useEffect, useState } from 'react'

export interface Settings {
  /** 点击书签时在新标签页打开；false 表示在当前标签页打开 */
  openInNewTab: boolean
  /** 侧边栏标签上方是否显示首字母分组 */
  showTagInitials: boolean
  /** 书签卡片上是否显示所在文件夹路径 */
  showFolderPath: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  openInNewTab: false,
  showTagInitials: true,
  showFolderPath: true,
}

const STORAGE_KEY = 'bookmark-settings'

/**
 * 只取认识的字段并且要类型对得上，
 * 这样以后增删设置项或者 localStorage 里是旧数据时都不会炸。
 */
function readSettings(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_SETTINGS

    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_SETTINGS

    const record = parsed as Record<string, unknown>
    const result = { ...DEFAULT_SETTINGS }
    for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
      if (typeof record[key] === 'boolean') {
        result[key] = record[key]
      }
    }
    return result
  } catch {
    // localStorage 内容坏了（不是 JSON）就当没设置过
    return DEFAULT_SETTINGS
  }
}

function storeSettings(settings: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // 存不进去就算了，不影响本次使用
  }
}

/** 设置项：读 localStorage、改了就写回去 */
export function useSettings() {
  const [settings, setSettings] = useState<Settings>(readSettings)

  useEffect(() => {
    storeSettings(settings)
  }, [settings])

  const updateSetting = useCallback(
    <K extends keyof Settings>(key: K, value: Settings[K]) => {
      setSettings((previous) =>
        previous[key] === value ? previous : { ...previous, [key]: value },
      )
    },
    [],
  )

  return { settings, updateSetting }
}
