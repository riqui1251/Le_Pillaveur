import { Link } from '@/i18n/navigation'
import type { ReactNode } from 'react'
import { typeset } from '@/i18n/typography'
import { cn } from '@/lib/utils'

const LINK = 'font-semibold text-pop underline decoration-2 underline-offset-4'
const TEXT = 'text-[17px] font-medium leading-[1.42]'
/** « 1. Le pari » : une étape numérotée. */
const STEP = /^(\d+)\. (.*)$/

function parseInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = []
  const regex = /(\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*)/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(typeset(text.slice(lastIndex, match.index)))
    }
    if (match[2] && match[3]) {
      const href = match[3]
      const isInternal = href.startsWith('/')
      nodes.push(
        isInternal ? (
          <Link key={`${match.index}-link`} href={href} className={LINK}>
            {typeset(match[2])}
          </Link>
        ) : (
          <a key={`${match.index}-link`} href={href} className={LINK} target="_blank" rel="noopener noreferrer">
            {typeset(match[2])}
          </a>
        )
      )
    } else if (match[4]) {
      nodes.push(<strong key={`${match.index}-bold`} className="font-bold">{typeset(match[4])}</strong>)
    }
    lastIndex = match.index + match[0].length
  }

  if (lastIndex < text.length) {
    nodes.push(typeset(text.slice(lastIndex)))
  }

  return nodes
}

export function renderMarkdown(markdown: string): ReactNode {
  // Un article relu sous Windows finit ses lignes par \r\n : les motifs ci-dessous ne le supportent pas.
  const lines = markdown.split(/\r?\n/)
  const elements: ReactNode[] = []
  let i = 0
  let key = 0

  while (i < lines.length) {
    const line = lines[i]

    if (line.startsWith('# ')) {
      elements.push(
        <h1 key={key++} className="mb-4 text-balance font-poster text-[clamp(2.5rem,12vw,3.25rem)] leading-[0.9] tracking-[-0.02em] sm:text-[60px] sm:leading-[0.9]">
          {parseInline(line.slice(2))}
        </h1>
      )
      i++
      continue
    }

    if (line.startsWith('## ')) {
      elements.push(
        <h2 key={key++} className="mb-2 mt-8 text-balance font-poster text-[36px] leading-[0.95] text-pop first:mt-0 sm:mt-10 sm:text-[42px] sm:leading-[0.95]">
          {parseInline(line.slice(3))}
        </h2>
      )
      i++
      continue
    }

    if (line.startsWith('### ')) {
      elements.push(
        <h3 key={key++} className="mb-1.5 mt-6 text-balance font-poster text-[26px] leading-none">
          {parseInline(line.slice(4))}
        </h3>
      )
      i++
      continue
    }

    if (line.startsWith('|')) {
      const tableLines: string[] = []
      while (i < lines.length && lines[i].startsWith('|')) {
        tableLines.push(lines[i])
        i++
      }
      if (tableLines.length >= 2) {
        const headers = tableLines[0].split('|').filter(Boolean).map((c) => c.trim())
        const rows = tableLines.slice(2).map((row) =>
          row.split('|').filter(Boolean).map((c) => c.trim())
        )
        elements.push(
          <div key={key++} className="my-4 overflow-x-auto rounded-2xl border-[2.5px] border-line bg-sheet">
            <table className="w-full text-left text-[15px]">
              <thead>
                <tr className="border-b-2 border-line bg-gold text-coal">
                  {headers.map((h) => (
                    <th key={h} className="px-4 py-2 font-bold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, ri) => (
                  <tr key={ri} className="border-b-2 border-dashed border-line/30 last:border-0">
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-4 py-2 font-medium">{parseInline(cell)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      }
      continue
    }

    if (line.startsWith('- ')) {
      const items: string[] = []
      while (i < lines.length && lines[i].startsWith('- ')) {
        items.push(lines[i].slice(2))
        i++
      }
      elements.push(
        <ul key={key++} className={cn('my-3 list-disc space-y-2 pl-6 marker:text-pop', TEXT)}>
          {items.map((item, idx) => (
            <li key={idx}>{parseInline(item)}</li>
          ))}
        </ul>
      )
      continue
    }

    if (STEP.test(line)) {
      const items: { n: string; text: string }[] = []
      for (let step = STEP.exec(lines[i]); step; step = STEP.exec(lines[++i] ?? '')) {
        items.push({ n: step[1], text: step[2] })
      }
      elements.push(
        <ol key={key++} className={cn('my-3 space-y-3', TEXT)}>
          {items.map(({ n, text }) => (
            <li key={n} className="flex gap-3">
              <span aria-hidden className="w-5 shrink-0 text-center font-poster text-[34px] leading-[0.85] text-pop">
                {n}
              </span>
              <span className="min-w-0">{parseInline(text)}</span>
            </li>
          ))}
        </ol>
      )
      continue
    }

    if (line.trim() === '') {
      i++
      continue
    }

    elements.push(
      <p key={key++} className={cn('my-3', TEXT)}>
        {parseInline(line)}
      </p>
    )
    i++
  }

  return <>{elements}</>
}
