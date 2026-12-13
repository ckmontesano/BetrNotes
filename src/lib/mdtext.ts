// Formatting commands for the raw Markdown view (a plain textarea).

export interface TextEdit {
  text: string
  selStart: number
  selEnd: number
}

function wrap(text: string, s: number, e: number, mark: string, placeholder: string): TextEdit {
  const before = text.slice(s - mark.length, s)
  const after = text.slice(e, e + mark.length)
  if (before === mark && after === mark) {
    // Already wrapped: unwrap.
    return { text: text.slice(0, s - mark.length) + text.slice(s, e) + text.slice(e + mark.length), selStart: s - mark.length, selEnd: e - mark.length }
  }
  const inner = text.slice(s, e) || placeholder
  return { text: text.slice(0, s) + mark + inner + mark + text.slice(e), selStart: s + mark.length, selEnd: s + mark.length + inner.length }
}

/** Apply `fn` to each line touched by the selection. */
function eachLine(text: string, s: number, e: number, fn: (line: string, i: number) => string): TextEdit {
  const start = text.lastIndexOf('\n', s - 1) + 1
  let end = text.indexOf('\n', Math.max(e - (e > s && text[e - 1] === '\n' ? 1 : 0), s))
  if (end < 0) end = text.length
  const lines = text.slice(start, end).split('\n').map(fn)
  const block = lines.join('\n')
  return { text: text.slice(0, start) + block + text.slice(end), selStart: start, selEnd: start + block.length }
}

const LIST_RE = /^(\s*)(?:[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d+\.\s+)/
const HEADING_RE = /^#{1,6}\s+/

function setPrefix(prefix: (i: number) => string, test: RegExp) {
  return (text: string, s: number, e: number) => {
    const start = text.lastIndexOf('\n', s - 1) + 1
    const firstLine = text.slice(start, text.indexOf('\n', start) < 0 ? undefined : text.indexOf('\n', start))
    const removing = test.test(firstLine)
    return eachLine(text, s, e, (line, i) => {
      const indent = line.match(/^\s*/)![0]
      const body = line.replace(LIST_RE, '$1').replace(HEADING_RE, '').replace(/^>\s?/, '').slice(indent.length)
      return removing ? indent + body : indent + prefix(i) + body
    })
  }
}

export const markdownActions: Record<string, (text: string, s: number, e: number) => TextEdit> = {
  bold: (t, s, e) => wrap(t, s, e, '**', 'bold text'),
  italic: (t, s, e) => wrap(t, s, e, '*', 'italic text'),
  strike: (t, s, e) => wrap(t, s, e, '~~', 'struck text'),
  inlineCode: (t, s, e) => wrap(t, s, e, '`', 'code'),
  heading1: setPrefix(() => '# ', /^#\s/),
  heading2: setPrefix(() => '## ', /^##\s/),
  heading3: setPrefix(() => '### ', /^###\s/),
  paragraph: (t, s, e) => eachLine(t, s, e, (l) => l.replace(HEADING_RE, '').replace(LIST_RE, '$1').replace(/^>\s?/, '')),
  bulletList: setPrefix(() => '- ', /^\s*[-*+]\s+(?!\[[ xX]\])/),
  orderedList: setPrefix((i) => `${i + 1}. `, /^\s*\d+\.\s+/),
  taskList: setPrefix(() => '- [ ] ', /^\s*[-*+]\s+\[[ xX]\]\s+/),
  quote: setPrefix(() => '> ', /^>\s?/),
  divider: (t, s) => {
    const ins = (s > 0 && t[s - 1] !== '\n' ? '\n\n' : '') + '---\n'
    return { text: t.slice(0, s) + ins + t.slice(s), selStart: s + ins.length, selEnd: s + ins.length }
  },
  codeBlock: (t, s, e) => {
    const inner = t.slice(s, e)
    const block = '```\n' + inner + (inner.endsWith('\n') || !inner ? '' : '\n') + '```\n'
    return { text: t.slice(0, s) + block + t.slice(e), selStart: s + 4, selEnd: s + 4 + inner.length }
  },
  table: (t, s) => {
    const tbl = '\n| Column | Column | Column |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |\n'
    return { text: t.slice(0, s) + tbl + t.slice(s), selStart: s + 3, selEnd: s + 9 }
  },
  toggleAllChecks: (t, s, e) => {
    const boxes = t.match(/^\s*[-*+]\s+\[([ xX])\]/gm) ?? []
    const allDone = boxes.length > 0 && boxes.every((b) => /\[[xX]\]/.test(b))
    const text = t.replace(/^(\s*[-*+]\s+)\[[ xX]\]/gm, `$1[${allDone ? ' ' : 'x'}]`)
    return { text, selStart: s, selEnd: e }
  },
}

export function insertLink(text: string, s: number, e: number, href: string, label?: string): TextEdit {
  const inner = label || text.slice(s, e) || href
  const md = `[${inner}](${href.replace(/ /g, '%20')})`
  return { text: text.slice(0, s) + md + text.slice(e), selStart: s + md.length, selEnd: s + md.length }
}

export function insertImageMd(text: string, s: number, src: string, alt: string): TextEdit {
  const md = `![${alt}](${src})`
  return { text: text.slice(0, s) + md + text.slice(s), selStart: s + md.length, selEnd: s + md.length }
}

export function markdownTaskStats(text: string) {
  const boxes = text.match(/^\s*[-*+]\s+\[([ xX])\]/gm) ?? []
  return { hasTasks: boxes.length > 0, allChecked: boxes.length > 0 && boxes.every((b) => /\[[xX]\]/.test(b)) }
}
