import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const projectRoot = import.meta.dirname
const outDir = resolve(projectRoot, 'dist')

/**
 * 把项目根目录的 manifest.json 和 img/ 复制进 dist/，
 * 让 dist/ 成为一个可以直接加载的 Chrome 扩展目录。
 * manifest.json 仍然只有一个真相来源（根目录那份）。
 */
function chromeExtensionAssets(): Plugin {
  return {
    name: 'chrome-extension-assets',
    apply: 'build',
    closeBundle() {
      mkdirSync(outDir, { recursive: true })

      const manifest = JSON.parse(
        readFileSync(resolve(projectRoot, 'manifest.json'), 'utf8'),
      ) as Record<string, unknown>
      writeFileSync(
        resolve(outDir, 'manifest.json'),
        `${JSON.stringify(manifest, null, 2)}\n`,
      )

      cpSync(resolve(projectRoot, 'img'), resolve(outDir, 'img'), {
        recursive: true,
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), chromeExtensionAssets()],
  resolve: {
    alias: {
      '@': resolve(projectRoot, './src'),
    },
  },
  build: {
    outDir,
    emptyOutDir: true,
    // Chrome 扩展不能有内联脚本，Vite 默认就是外链 module 脚本，无需额外配置
    target: 'chrome120',
  },
})
