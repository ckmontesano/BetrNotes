// Fills the hidden #print-root with the note as it should appear on paper.
// On screen it's hidden; in print media it's the only thing shown.

export interface PrintJob {
  title: string
  meta: string | null
  body: string
  paper: 'letter' | 'a4'
  pageNumbers: boolean
  linkAddresses: boolean
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

export function buildPrintHTML(job: PrintJob) {
  const root = document.getElementById('print-root')
  if (!root) return
  root.className = job.linkAddresses ? 'print-links' : ''
  root.innerHTML = `
    <article class="print-page">
      <h1 class="print-title">${esc(job.title)}</h1>
      ${job.meta ? `<div class="print-meta">${esc(job.meta)}</div>` : ''}
      <div class="print-body">${job.body}</div>
    </article>`

  // @page margin boxes give a running footer where the engine supports them
  // (Chromium/WebView2); WebKit ignores them and prints without a footer.
  const footer = job.pageNumbers
    ? `@bottom-left { content: "${job.title.replace(/["\\]/g, '\\$&')}"; font: 9pt 'Inter Variable', sans-serif; color: #5C5C5C; }
       @bottom-right { content: counter(page) " / " counter(pages); font: 9pt 'Inter Variable', sans-serif; color: #5C5C5C; }`
    : ''
  let style = document.getElementById('print-page-style')
  if (!style) {
    style = document.createElement('style')
    style.id = 'print-page-style'
    document.head.append(style)
  }
  style.textContent = `@page { size: ${job.paper === 'a4' ? 'A4' : 'letter'}; margin: 0.75in 0.75in 0.85in; ${footer} }`
}
