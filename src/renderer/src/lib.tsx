import { useEffect, useRef, useState } from 'react'

type Api = typeof import('../../core/api')
type Fn<K extends keyof Api> = Extract<Api[K], (...a: any[]) => any>

declare global {
  interface Window {
    qm: {
      platform: string
      call(method: string, ...args: unknown[]): Promise<any>
      invoke(channel: string, ...args: unknown[]): Promise<any>
      on(channel: 'changed' | 'sync' | 'update' | 'mailto', cb: (...a: any[]) => void): () => void
      pathFor(file: File): string
    }
  }
}

/** Typed call into the mail core running in the main process. */
export const call = <K extends keyof Api>(method: K, ...args: Parameters<Fn<K>>): Promise<Awaited<ReturnType<Fn<K>>>> =>
  window.qm.call(method, ...args)

/** Is this Ctrl+C with no text selected? (With text selected, the browser's own copy is what is wanted.) */
export const copiesEmail = (e: KeyboardEvent, doc = document) =>
  (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'c' && !doc.getSelection()?.toString()

/** Copies text that points an agent at these messages. Returns what to tell the person. */
export async function copyEmails(ids: number[]) {
  await navigator.clipboard.writeText(await call('describeMessages', ids))
  return ids.length === 1 ? 'Copied a reference to this email' : `Copied references to ${ids.length} emails`
}

export type Account = ReturnType<Api['listAccounts']>[number]
export type FolderRow = ReturnType<Api['listFolders']>[number]
export type Thread = ReturnType<Api['listThreads']>[number]
export type Meta = ReturnType<Api['getThread']>[number]
export type Message = Awaited<ReturnType<Api['getMessage']>>
export type Person = { name: string; address: string }
export interface FileRef { path: string; name: string; size: number }

const PATHS: Record<string, string> = {
  search: 'M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
  inbox: 'M19 3H4.99c-1.11 0-1.98.89-1.98 2L3 19c0 1.1.88 2 1.99 2H19c1.1 0 2-.9 2-2V5c0-1.11-.9-2-2-2zm0 12h-4c0 1.66-1.35 3-3 3s-3-1.34-3-3H4.99V5H19v10z',
  star: 'M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z',
  starOff: 'M22 9.24l-7.19-.62L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.63-7.03L22 9.24zM12 15.4l-3.76 2.27 1-4.28-3.32-2.88 4.38-.38L12 6.1l1.71 4.04 4.38.38-3.32 2.88 1 4.28L12 15.4z',
  sent: 'M2.01 21L23 12 2.01 3 2 10l15 2-15 2z',
  drafts: 'M6 2c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6H6zm7 7V3.5L18.5 9H13z',
  trash: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
  archive: 'M20.54 5.23l-1.39-1.68C18.88 3.21 18.47 3 18 3H6c-.47 0-.88.21-1.16.55L3.46 5.23C3.17 5.57 3 6.02 3 6.5V19c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V6.5c0-.48-.17-.93-.46-1.27zM12 17.5L6.5 12H10v-2h4v2h3.5L12 17.5zM5.12 5l.81-1h12l.94 1H5.12z',
  junk: 'M15.73 3H8.27L3 8.27v7.46L8.27 21h7.46L21 15.73V8.27L15.73 3zM12 17.3c-.72 0-1.3-.58-1.3-1.3 0-.72.58-1.3 1.3-1.3.72 0 1.3.58 1.3 1.3 0 .72-.58 1.3-1.3 1.3zm1-4.3h-2V7h2v6z',
  back: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
  refresh: 'M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z',
  edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  close: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  attach: 'M16.5 6v11.5c0 2.21-1.79 4-4 4s-4-1.79-4-4V5c0-1.38 1.12-2.5 2.5-2.5s2.5 1.12 2.5 2.5v10.5c0 .55-.45 1-1 1s-1-.45-1-1V6H10v9.5c0 1.38 1.12 2.5 2.5 2.5s2.5-1.12 2.5-2.5V5c0-2.21-1.79-4-4-4S7 2.79 7 5v12.5c0 3.04 2.46 5.5 5.5 5.5s5.5-2.46 5.5-5.5V6h-1.5z',
  reply: 'M10 9V5l-7 7 7 7v-4.1c5 0 8.5 1.6 11 5.1-1-5-4-10-11-11z',
  replyAll: 'M7 8V5l-7 7 7 7v-3l-4-4 4-4zm6 1V5l-7 7 7 7v-4.1c5 0 8.5 1.6 11 5.1-1-5-4-10-11-11z',
  forward: 'M12 8V4l8 8-8 8v-4H4V8z',
  unread: 'M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z',
  read: 'M21.99 8c0-.72-.37-1.35-.94-1.7L12 1 2.95 6.3C2.38 6.65 2 7.28 2 8v10c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2l-.01-10zM12 13L3.74 7.84 12 3l8.26 4.84L12 13z',
  prev: 'M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z',
  next: 'M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z',
  folder: 'M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z',
  chat: 'M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM9 11H7V9h2v2zm4 0h-2V9h2v2zm4 0h-2V9h2v2z',
  download: 'M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z',
  person: 'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
  keyboard: 'M20 5H4c-1.1 0-1.99.9-1.99 2L2 17c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm-9 3h2v2h-2V8zm0 3h2v2h-2v-2zM8 8h2v2H8V8zm0 3h2v2H8v-2zm-1 2H5v-2h2v2zm0-3H5V8h2v2zm9 7H8v-2h8v2zm0-4h-2v-2h2v2zm0-3h-2V8h2v2zm3 3h-2v-2h2v2zm0-3h-2V8h2v2z',
  heart: 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
  place: 'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 0 1 0-5 2.5 2.5 0 0 1 0 5z',
  people: 'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
  add: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  copy: 'M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z',
  check: 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
  settings: 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z',
  popout: 'M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z',
  more: 'M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z',
  up: 'M12 8l-6 6 1.41 1.41L12 10.83l4.59 4.58L18 14z',
  down: 'M16.59 8.59L12 13.17 7.41 8.59 6 10l6 6 6-6z',
  caret: 'M7 10l5 5 5-5z',
  split: 'M3 15h8v-2H3v2zm0 4h8v-2H3v2zm0-8h8V9H3v2zm0-6v2h8V5H3zm10 0h8v14h-8V5z',
  rows: 'M4 15h16v-2H4v2zm0 4h16v-2H4v2zm0-8h16V9H4v2zm0-6v2h16V5H4z'
}

const KINDS: [exts: string[], label: string, name: string, color: string][] = [
  [['pdf'], 'PDF', 'PDF', '#d93025'],
  [['doc', 'docx', 'odt', 'rtf', 'pages'], 'DOC', 'Word document', '#1a73e8'],
  [['xls', 'xlsx', 'xlsm', 'csv', 'ods', 'numbers'], 'XLS', 'Spreadsheet', '#188038'],
  [['ppt', 'pptx', 'odp', 'key'], 'PPT', 'Presentation', '#e8710a'],
  [['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'heic', 'tif', 'tiff', 'svg'], 'IMG', 'Image', '#9334e6'],
  [['zip', 'rar', '7z', 'gz', 'tar', 'tgz'], 'ZIP', 'Archive', '#5f6368'],
  [['mp4', 'mov', 'avi', 'mkv', 'webm'], 'VID', 'Video', '#c5221f'],
  [['mp3', 'wav', 'm4a', 'ogg', 'flac'], 'AUD', 'Audio', '#007b83'],
  [['ics'], 'ICS', 'Calendar invite', '#1a73e8'],
  [['txt', 'md', 'log', 'json', 'xml'], 'TXT', 'Text', '#5f6368']
]

/** A short badge, a readable type and a colour for a file, from its extension (or its MIME type). */
export function fileKind(f: { filename: string; mime?: string }) {
  const ext = /\.([a-z0-9]{1,8})$/i.exec(f.filename)?.[1]?.toLowerCase() ?? ''
  const hit = KINDS.find(k => k[0].includes(ext)) ?? ((f.mime ?? '').startsWith('image/') ? KINDS[4] : undefined)
  return hit
    ? { label: hit[1], name: hit[2], color: hit[3] }
    : { label: (ext || 'file').slice(0, 4).toUpperCase(), name: ext ? `${ext.toUpperCase()} file` : 'File', color: '#5f6368' }
}

export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}

/** The Qmail mark: a Q on a rounded tile. Keep in step with scripts/make-icon.cjs. */
export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      <rect width="48" height="48" rx="12" fill="#0b57d0" />
      <circle cx="23" cy="23" r="10.5" fill="none" stroke="#fff" strokeWidth="5.5" />
      <path d="M28 28l8.5 8.5" stroke="#a8c7fa" strokeWidth="5.5" strokeLinecap="round" />
    </svg>
  )
}

export function IconButton(p: { icon: string; label: string; onClick?: (e: React.MouseEvent) => void; active?: boolean; size?: number }) {
  return (
    <button type="button" className={`icon-btn${p.active ? ' active' : ''}`} title={p.label} aria-label={p.label} onClick={p.onClick}>
      <Icon name={p.icon} size={p.size} />
    </button>
  )
}

/** An icon button that drops a small list of actions. */
export function Menu(p: { icon: string; label: string; size?: number; items: [label: string, run: () => void][] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [open])
  return (
    <span className="menu" ref={ref}>
      <IconButton icon={p.icon} label={p.label} size={p.size} onClick={() => setOpen(o => !o)} />
      {open && (
        <ul role="menu">
          {p.items.map(([label, run]) => <li key={label} role="menuitem" onClick={() => (setOpen(false), run())}>{label}</li>)}
        </ul>
      )}
    </span>
  )
}

export const who = (p: Person) => p.name || p.address
export const fmt = (p: Person) => (p.name ? `${p.name} <${p.address}>` : p.address)
export const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
export const fileSize = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

export function shortDate(ms: number) {
  const d = new Date(ms)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
  return d.toLocaleDateString([], { year: '2-digit', month: 'numeric', day: 'numeric' })
}
export const longDate = (ms: number) =>
  new Date(ms).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })

const AVATARS = ['#1a73e8', '#d93025', '#188038', '#e37400', '#9334e6', '#12b5cb', '#c5221f', '#3949ab', '#00897b', '#ad1457']
export function avatarColor(s: string) {
  let h = 0
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return AVATARS[h % AVATARS.length]
}

/**
 * Make email HTML safe to place in the app's own document (the compose editor):
 * no scripts, no event handlers, no frames, forms, or styles that could restyle the app.
 */
export function sanitize(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('script,style,link,meta,base,iframe,frame,object,embed,form,input,button,textarea,select,svg,math,template').forEach(n => n.remove())
  doc.querySelectorAll('*').forEach(el => {
    for (const a of [...el.attributes]) {
      const v = a.value.replace(/\s/g, '').toLowerCase()
      if (a.name.startsWith('on') || a.name === 'srcdoc' || a.name === 'id' || a.name === 'class' ||
          (['href', 'src', 'action', 'formaction', 'xlink:href'].includes(a.name) && /^(javascript|vbscript|data:text)/.test(v)))
        el.removeAttribute(a.name)
    }
    const st = el.getAttribute('style')
    if (st && /position\s*:\s*(fixed|absolute)|url\s*\(|expression/i.test(st)) el.removeAttribute('style')
  })
  return doc.body.innerHTML
}
