import { invoke } from '@tauri-apps/api/core'
import { join } from '@tauri-apps/api/path'
import { open, save } from '@tauri-apps/plugin-dialog'
import { readTextFile, writeTextFile } from '@tauri-apps/plugin-fs'
import { openUrl } from '@tauri-apps/plugin-opener'
import { getBaseName, isTauri } from './platform'

export interface SourceFile {
  name: string
  path?: string
  content: string
}

export type DropPhase = 'enter' | 'over' | 'drop' | 'leave'

function readBrowserFile(file: File): Promise<string> {
  return file.text()
}

function pickBrowserFiles(options: {
  accept: string
  multiple: boolean
}): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = options.accept
    input.multiple = options.multiple
    input.style.position = 'fixed'
    input.style.left = '-9999px'

    let settled = false
    const finish = (files: File[]) => {
      if (settled) return
      settled = true
      input.remove()
      resolve(files)
    }

    input.addEventListener('change', () => {
      finish(Array.from(input.files ?? []))
    })
    input.addEventListener('cancel', () => finish([]))
    document.body.appendChild(input)
    input.click()
  })
}

function cleanText(content: string): string {
  return content.replace(/^\uFEFF/, '')
}

async function readTauriTextFiles(paths: string[]): Promise<SourceFile[]> {
  const files: SourceFile[] = []
  for (const path of paths) {
    const content = await readTextFile(path)
    files.push({
      name: getBaseName(path),
      path,
      content: cleanText(content),
    })
  }
  return files
}

/** 将拖入的文件路径加入本次运行的 fs scope。 */
export async function allowDroppedPaths(paths: string[]): Promise<void> {
  if (!isTauri() || paths.length === 0) return
  await invoke('allow_dropped_paths', { paths })
}

export async function pickLrcFiles(): Promise<SourceFile[]> {
  if (!isTauri()) {
    const files = await pickBrowserFiles({ accept: '.lrc', multiple: true })
    const output: SourceFile[] = []
    for (const file of files) {
      output.push({ name: file.name, content: cleanText(await readBrowserFile(file)) })
    }
    return output
  }

  const selected = await open({
    multiple: true,
    title: '导入 LRC 歌词',
    filters: [{ name: 'LRC 歌词', extensions: ['lrc'] }],
  })

  if (!selected) return []
  const paths = Array.isArray(selected) ? selected : [selected]
  return readTauriTextFiles(paths)
}

export async function readDroppedLrcPaths(paths: string[]): Promise<SourceFile[]> {
  const lrcPaths = paths.filter((path) => /\.lrc$/i.test(path))
  if (lrcPaths.length === 0) return []

  await allowDroppedPaths(lrcPaths)
  return readTauriTextFiles(lrcPaths)
}

export async function readDroppedBrowserFiles(files: File[]): Promise<SourceFile[]> {
  const lrcFiles = files.filter((file) => /\.lrc$/i.test(file.name))
  const output: SourceFile[] = []
  for (const file of lrcFiles) {
    output.push({ name: file.name, content: cleanText(await readBrowserFile(file)) })
  }
  return output
}

export async function pickJsonFile(): Promise<SourceFile | null> {
  if (!isTauri()) {
    const files = await pickBrowserFiles({
      accept: 'application/json,.json',
      multiple: false,
    })
    if (!files[0]) return null
    return {
      name: files[0].name,
      content: cleanText(await readBrowserFile(files[0])),
    }
  }

  const selected = await open({
    multiple: false,
    title: '导入粤拼词典',
    filters: [{ name: 'JSON 词典', extensions: ['json'] }],
  })
  if (!selected || Array.isArray(selected)) return null

  return {
    name: getBaseName(selected),
    path: selected,
    content: cleanText(await readTextFile(selected)),
  }
}

export async function pickExportDirectory(): Promise<string | null> {
  if (!isTauri()) {
    throw new Error('批量导出目录仅桌面端 / Android 应用内可用。')
  }

  const selected = await open({
    directory: true,
    multiple: false,
    title: '选择批量导出目录',
  })
  if (!selected || Array.isArray(selected)) return null
  return selected
}

function safeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '_')
}

export async function writeLrcToDirectory(
  directory: string,
  fileName: string,
  content: string,
): Promise<string> {
  const path = await join(directory, safeFileName(fileName))
  await writeTextFile(path, content)
  return path
}

function downloadInBrowser(fileName: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export async function saveLrcFile(
  content: string,
  defaultName: string,
): Promise<string | null> {
  if (!isTauri()) {
    downloadInBrowser(defaultName, content)
    return defaultName
  }

  const path = await save({
    title: '导出 LRC 歌词',
    defaultPath: safeFileName(defaultName),
    filters: [{ name: 'LRC 歌词', extensions: ['lrc'] }],
  })
  if (!path) return null

  await writeTextFile(path, content)
  return path
}

export interface DownloadFile {
  name: string
  content: string
}

export async function downloadZip(
  files: DownloadFile[],
  zipName: string,
): Promise<void> {
  if (files.length === 0) return

  const { zipSync, strToU8 } = await import('fflate')
  const entries: Record<string, Uint8Array> = {}
  for (const file of files) {
    entries[safeFileName(file.name)] = strToU8(file.content)
  }

  const zipped = zipSync(entries, { level: 6 })
  const blob = new Blob([zipped.buffer as ArrayBuffer], {
    type: 'application/zip',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = safeFileName(zipName)
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export async function openExternal(url: string): Promise<void> {
  if (isTauri()) {
    try {
      await openUrl(url)
      return
    } catch {
      // 插件不可用时退回浏览器打开。
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer')
}

export interface NativeDropInfo {
  phase: DropPhase
  paths: string[]
}

/**
 * Tauri v2 原生拖拽监听。底层事件名为 `tauri://drag-drop`，
 * 官方推荐通过 Webview.onDragDropEvent 订阅，以获得跨平台一致的 payload。
 */
export async function listenNativeFileDrop(
  handler: (info: NativeDropInfo) => void,
): Promise<() => void> {
  if (!isTauri()) return () => {}

  const { getCurrentWebview } = await import('@tauri-apps/api/webview')
  return getCurrentWebview().onDragDropEvent((event) => {
    const payload = event.payload
    if (payload.type === 'over') {
      handler({ phase: 'over', paths: [] })
      return
    }
    if (payload.type === 'leave') {
      handler({ phase: 'leave', paths: [] })
      return
    }
    if (payload.type === 'enter') {
      handler({ phase: 'enter', paths: payload.paths })
      return
    }
    if (payload.type === 'drop') {
      handler({ phase: 'drop', paths: payload.paths })
    }
  })
}
