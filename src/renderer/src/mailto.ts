import { type ComposeState, blankDraft } from './Compose'
import { esc } from './lib'

const decode = (s: string) => {
  try { return decodeURIComponent(s) } catch { return s }
}
const line = (s: string) => s.replace(/[\r\n]+/g, ' ').trim()

/** The message a mailto: link asks for. Only addresses, subject and plain text are taken; a link cannot attach files. */
export function mailtoDraft(url: string, from: number): ComposeState {
  const [path, ...rest] = url.replace(/^mailto:(\/\/)?/i, '').split('#')[0].split('?')
  const d = blankDraft(from)
  const add = (a: string, b: string) => [a, line(b)].filter(Boolean).join(', ')
  d.to = add('', decode(path))
  for (const part of rest.join('?').split('&')) {
    const at = part.indexOf('=')
    if (at < 0) continue
    const value = decode(part.slice(at + 1)) // "+" is a plus sign in mailto links, not a space
    switch (part.slice(0, at).toLowerCase()) {
      case 'to': d.to = add(d.to, value); break
      case 'cc': d.cc = add(d.cc, value); break
      case 'bcc': d.bcc = add(d.bcc, value); break
      case 'subject': d.subject = line(value); break
      case 'body': d.html = esc(value).replace(/\r\n|\r|\n/g, '<br>'); break
    }
  }
  return d
}
