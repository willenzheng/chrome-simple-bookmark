import type { ReactNode } from 'react'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { ThemeSelector } from '@/components/theme-selector'
import type { Settings } from '@/hooks/use-settings'
import type { Theme } from '@/hooks/use-theme'

interface SettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  theme: Theme
  onThemeChange: (theme: Theme) => void
  settings: Settings
  onChange: <K extends keyof Settings>(key: K, value: Settings[K]) => void
}

interface SettingRowProps {
  id: string
  label: string
  description: ReactNode
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}

function SettingRow({
  id,
  label,
  description,
  checked,
  onCheckedChange,
}: SettingRowProps) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <div className="flex flex-col gap-1">
        <Label htmlFor={id} className="text-sm font-medium">
          {label}
        </Label>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>
      </div>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        className="mt-0.5 shrink-0"
      />
    </div>
  )
}

export function SettingsDialog({
  open,
  onOpenChange,
  theme,
  onThemeChange,
  settings,
  onChange,
}: SettingsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>设置</DialogTitle>
          <DialogDescription>
            主题和其他改动会立刻生效，并记在这台浏览器里。
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col divide-y">
          <div className="flex flex-col gap-2 py-3">
            <div className="flex flex-col gap-1">
              <p className="text-sm font-medium">主题</p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                选择浅色、深色，或跟随系统设置自动切换。
              </p>
            </div>
            <ThemeSelector value={theme} onChange={onThemeChange} />
          </div>
          <SettingRow
            id="setting-open-in-new-tab"
            label="在新标签页打开书签"
            description="关掉就在当前标签页打开。"
            checked={settings.openInNewTab}
            onCheckedChange={(checked) => onChange('openInNewTab', checked)}
          />
          <SettingRow
            id="setting-show-tag-initials"
            label="侧边栏显示字母分组"
            description="在标签上方标注拼音 / 英文字母首字母，方便定位。"
            checked={settings.showTagInitials}
            onCheckedChange={(checked) => onChange('showTagInitials', checked)}
          />
          <SettingRow
            id="setting-show-folder-path"
            label="卡片显示文件夹路径"
            description="在书签网址下方显示所在文件夹的完整路径。"
            checked={settings.showFolderPath}
            onCheckedChange={(checked) => onChange('showFolderPath', checked)}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}
