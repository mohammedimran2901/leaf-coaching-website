import 'server-only'

import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
  type RGB,
} from 'pdf-lib'

/**
 * Typeset a finished, branded PDF from text the content API receives
 * (`pdfContent`). ChatGPT writes the words; this turns them into a Leaf
 * Coaching booklet with a cover page, headings, lists, quotes, running
 * headers and page numbers — then the file is stored privately exactly like an
 * uploaded PDF.
 *
 * The text uses the same small Markdown subset as Tea Stories: blank lines for
 * paragraphs, `##` / `###` headings, `-` lists, `>` quotes, `---` rules,
 * `**bold**` and `*italic*`.
 */

export class PdfDocumentError extends Error {
  status = 400
  constructor(message: string) {
    super(message)
    this.name = 'PdfDocumentError'
  }
}

export interface WorkbookPdfInput {
  title: string
  subtitle?: string
  content: string
}

/* -------------------------------------------------------------------------- */
/* Page geometry and brand palette                                            */
/* -------------------------------------------------------------------------- */

const PAGE_WIDTH = 595.28 // A4
const PAGE_HEIGHT = 841.89

const MARGIN_X = 62
const MARGIN_TOP = 78
const MARGIN_BOTTOM = 68
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2
const MAX_PAGES = 120

const forest = rgb(0x1f / 255, 0x3d / 255, 0x2b / 255)
const forestSoft = rgb(0x3a / 255, 0x5c / 255, 0x45 / 255)
const clay = rgb(0xc4 / 255, 0x74 / 255, 0x4a / 255)
const sand = rgb(0xf6 / 255, 0xf1 / 255, 0xe7 / 255)
const inkSoft = rgb(0x5c / 255, 0x55 / 255, 0x4d / 255)
const inkMuted = rgb(0x8a / 255, 0x81 / 255, 0x78 / 255)
const rule = rgb(0xe2 / 255, 0xd7 / 255, 0xc3 / 255)

interface Fonts {
  serif: PDFFont
  serifBold: PDFFont
  serifItalic: PDFFont
  sans: PDFFont
  sansBold: PDFFont
  sansItalic: PDFFont
}

/* -------------------------------------------------------------------------- */
/* Text cleanup and inline formatting                                         */
/* -------------------------------------------------------------------------- */

const CHAR_MAP: Record<string, string> = {
  '\u2018': "'",
  '\u2019': "'",
  '\u201c': '"',
  '\u201d': '"',
  '\u2013': '-',
  '\u2014': '-',
  '\u2026': '...',
  '\u00a0': ' ',
  '\u2022': '-',
  '\u00b7': '-',
  '\t': ' ',
}

/** Standard PDF fonts use WinAnsi; drop anything they cannot encode. */
function sanitise(text: string): string {
  let out = ''
  for (const char of text) {
    const mapped = CHAR_MAP[char] ?? char
    for (const piece of mapped) {
      const code = piece.codePointAt(0) ?? 0
      if (code === 10) {
        out += piece
      } else if (code >= 32 && code <= 0xff) {
        out += piece
      }
    }
  }
  return out
}

interface Run {
  text: string
  bold?: boolean
  italic?: boolean
}

function parseInline(text: string): Run[] {
  const runs: Run[] = []
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*)/g
  let last = 0
  let match: RegExpExecArray | null

  const push = (value: string, style: Partial<Run> = {}) => {
    const clean = sanitise(value)
    if (clean) runs.push({ text: clean, ...style })
  }

  while ((match = pattern.exec(text))) {
    push(text.slice(last, match.index))
    const piece = match[0]
    if (piece.startsWith('**')) {
      push(piece.slice(2, -2), { bold: true })
    } else {
      push(piece.slice(1, -1), { italic: true })
    }
    last = match.index + piece.length
  }
  push(text.slice(last))
  return runs.length ? runs : [{ text: '' }]
}

function runFont(fonts: Fonts, run: Run, family: 'serif' | 'sans'): PDFFont {
  if (family === 'sans') {
    if (run.bold) return fonts.sansBold
    if (run.italic) return fonts.sansItalic
    return fonts.sans
  }
  if (run.bold) return fonts.serifBold
  if (run.italic) return fonts.serifItalic
  return fonts.serif
}

interface WrappedRun {
  text: string
  font: PDFFont
  width: number
}

interface WrappedLine {
  runs: WrappedRun[]
  width: number
}

function wrapRuns(
  runs: Run[],
  fonts: Fonts,
  family: 'serif' | 'sans',
  size: number,
  maxWidth: number,
): WrappedLine[] {
  const lines: WrappedLine[] = []
  let current: WrappedLine = { runs: [], width: 0 }

  const append = (text: string, font: PDFFont, width: number) => {
    const last = current.runs[current.runs.length - 1]
    if (last && last.font === font) {
      last.text += text
      last.width += width
    } else {
      current.runs.push({ text, font, width })
    }
    current.width += width
  }

  const finish = () => {
    lines.push(current)
    current = { runs: [], width: 0 }
  }

  for (const run of runs) {
    const font = runFont(fonts, run, family)
    const parts = run.text.split(/(\s+)/).filter((part) => part.length > 0)

    for (const part of parts) {
      if (/^\s+$/.test(part)) {
        const spaceWidth = font.widthOfTextAtSize(' ', size)
        if (current.width === 0) continue
        if (current.width + spaceWidth > maxWidth) {
          finish()
          continue
        }
        append(' ', font, spaceWidth)
        continue
      }

      const width = font.widthOfTextAtSize(part, size)

      if (current.width > 0 && current.width + width > maxWidth) finish()

      if (width > maxWidth) {
        // A single word wider than the column: hard-break it.
        let chunk = ''
        for (const char of part) {
          const candidate = chunk + char
          if (font.widthOfTextAtSize(candidate, size) > maxWidth && chunk) {
            append(chunk, font, font.widthOfTextAtSize(chunk, size))
            finish()
            chunk = char
          } else {
            chunk = candidate
          }
        }
        if (chunk) append(chunk, font, font.widthOfTextAtSize(chunk, size))
        continue
      }

      append(part, font, width)
    }
  }

  if (current.width > 0 || lines.length === 0) finish()
  return lines
}

/* -------------------------------------------------------------------------- */
/* Layout engine                                                              */
/* -------------------------------------------------------------------------- */

interface Layout {
  doc: PDFDocument
  fonts: Fonts
  title: string
  page: PDFPage
  y: number
  pageNumber: number
}

function drawLine(
  layout: Layout,
  line: WrappedLine,
  x: number,
  y: number,
  size: number,
  color: RGB,
) {
  let cursor = x
  for (const run of line.runs) {
    layout.page.drawText(run.text, {
      x: cursor,
      y,
      size,
      font: run.font,
      color,
    })
    cursor += run.width
  }
}

function newContentPage(layout: Layout) {
  if (layout.pageNumber >= MAX_PAGES) {
    throw new PdfDocumentError(
      `That content is too long for one PDF (more than ${MAX_PAGES} pages). Split it into two resources.`,
    )
  }
  const page = layout.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT])
  layout.page = page
  layout.pageNumber += 1

  // Running header: small title with a hairline beneath.
  const header = sanitise(layout.title).slice(0, 90)
  page.drawText(header, {
    x: MARGIN_X,
    y: PAGE_HEIGHT - 46,
    size: 8.5,
    font: layout.fonts.sans,
    color: inkMuted,
  })
  page.drawRectangle({
    x: MARGIN_X,
    y: PAGE_HEIGHT - 56,
    width: CONTENT_WIDTH,
    height: 0.6,
    color: rule,
  })

  // Footer: page number.
  const label = String(layout.pageNumber)
  const labelWidth = layout.fonts.sans.widthOfTextAtSize(label, 9)
  page.drawText(label, {
    x: (PAGE_WIDTH - labelWidth) / 2,
    y: 34,
    size: 9,
    font: layout.fonts.sans,
    color: inkMuted,
  })

  layout.y = PAGE_HEIGHT - MARGIN_TOP - 22
}

function ensureSpace(layout: Layout, needed: number) {
  if (layout.y - needed < MARGIN_BOTTOM) newContentPage(layout)
}

function drawParagraph(
  layout: Layout,
  text: string,
  options: {
    size: number
    lineHeight: number
    color: RGB
    width?: number
    spaceAfter?: number
  },
) {
  const width = options.width ?? CONTENT_WIDTH
  const lines = wrapRuns(parseInline(text), layout.fonts, 'serif', options.size, width)

  for (const line of lines) {
    ensureSpace(layout, options.lineHeight)
    layout.y -= options.lineHeight
    drawLine(layout, line, MARGIN_X, layout.y, options.size, options.color)
  }
  layout.y -= options.spaceAfter ?? 0
}

function drawHeading(layout: Layout, text: string, level: 2 | 3) {
  const size = level === 2 ? 22 : 15.5
  const lineHeight = level === 2 ? 28 : 21
  const color = level === 2 ? forest : forestSoft

  const lines = wrapRuns(parseInline(text), layout.fonts, 'serif', size, CONTENT_WIDTH)
  ensureSpace(layout, lineHeight * (lines.length + 1) + 26)
  layout.y -= level === 2 ? 14 : 10

  for (const line of lines) {
    layout.y -= lineHeight
    drawLine(layout, line, MARGIN_X, layout.y, size, color)
  }
  layout.y -= level === 2 ? 8 : 5
}

function drawList(layout: Layout, items: string[]) {
  const size = 11.5
  const lineHeight = 17
  const indent = 16

  for (const item of items) {
    const lines = wrapRuns(
      parseInline(item),
      layout.fonts,
      'serif',
      size,
      CONTENT_WIDTH - indent,
    )
    ensureSpace(layout, lineHeight)
    layout.y -= lineHeight
    layout.page.drawCircle({
      x: MARGIN_X + 4.5,
      y: layout.y + size * 0.32,
      size: 1.6,
      color: forestSoft,
    })
    for (let index = 0; index < lines.length; index += 1) {
      if (index > 0) {
        ensureSpace(layout, lineHeight)
        layout.y -= lineHeight
      }
      drawLine(layout, lines[index], MARGIN_X + indent, layout.y, size, inkSoft)
    }
    layout.y -= 4
  }
  layout.y -= 6
}

function drawQuote(layout: Layout, text: string) {
  const size = 13.5
  const lineHeight = 22
  const indent = 20
  const lines = wrapRuns(
    parseInline(text),
    layout.fonts,
    'serif',
    size,
    CONTENT_WIDTH - indent,
  )
  ensureSpace(layout, lineHeight * Math.min(lines.length, 3))

  const startY = layout.y + 6
  for (const line of lines) {
    ensureSpace(layout, lineHeight)
    layout.y -= lineHeight
    drawLine(layout, line, MARGIN_X + indent, layout.y, size, forest)
  }
  const endY = Math.max(layout.y - 4, MARGIN_BOTTOM)

  layout.page.drawRectangle({
    x: MARGIN_X + 4,
    y: endY,
    width: 2,
    height: Math.max(0, startY - endY),
    color: clay,
  })
  layout.y -= 14
}

function drawRule(layout: Layout) {
  ensureSpace(layout, 24)
  layout.y -= 10
  layout.page.drawRectangle({
    x: MARGIN_X,
    y: layout.y,
    width: CONTENT_WIDTH,
    height: 0.8,
    color: rule,
  })
  layout.y -= 16
}

function drawBlocks(layout: Layout, content: string) {
  const blocks = content
    .replace(/\r\n/g, '\n')
    .trim()
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)

  for (const block of blocks) {
    const lines = block.split('\n')

    if (/^---+$/.test(block)) {
      drawRule(layout)
      continue
    }

    if (block.startsWith('### ')) {
      drawHeading(layout, block.slice(4).trim(), 3)
      continue
    }

    if (block.startsWith('## ') || block.startsWith('# ')) {
      drawHeading(layout, block.replace(/^#{1,2}\s+/, '').trim(), 2)
      continue
    }

    if (lines.every((line) => line.trimStart().startsWith('- '))) {
      drawList(
        layout,
        lines.map((line) => line.trimStart().slice(2).trim()),
      )
      continue
    }

    if (lines.every((line) => line.trimStart().startsWith('> '))) {
      drawQuote(
        layout,
        lines.map((line) => line.trimStart().slice(2).trim()).join('\n'),
      )
      continue
    }

    // A paragraph; single newlines inside it are treated as line breaks.
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      drawParagraph(layout, trimmed, {
        size: 11.5,
        lineHeight: 18.2,
        color: inkSoft,
      })
    }
    layout.y -= 10
  }
}

/* -------------------------------------------------------------------------- */
/* Cover page                                                                 */
/* -------------------------------------------------------------------------- */

function drawCover(layout: Layout, title: string, subtitle: string) {
  const page = layout.page

  page.drawRectangle({
    x: 0,
    y: 0,
    width: PAGE_WIDTH,
    height: PAGE_HEIGHT,
    color: forest,
  })

  page.drawText('LEAF COACHING', {
    x: MARGIN_X,
    y: PAGE_HEIGHT - 84,
    size: 9,
    font: layout.fonts.sansBold,
    color: sand,
    opacity: 0.75,
  })

  page.drawRectangle({
    x: MARGIN_X,
    y: PAGE_HEIGHT - 100,
    width: 46,
    height: 2,
    color: clay,
  })

  const titleLines = wrapRuns(
    parseInline(title),
    layout.fonts,
    'serif',
    34,
    CONTENT_WIDTH - 20,
  )

  let y = PAGE_HEIGHT - 230
  for (const line of titleLines) {
    drawLine(layout, line, MARGIN_X, y, 34, sand)
    y -= 42
  }

  if (subtitle.trim()) {
    const subtitleLines = wrapRuns(
      parseInline(subtitle),
      layout.fonts,
      'sans',
      14,
      CONTENT_WIDTH - 40,
    )
    y -= 10
    for (const line of subtitleLines) {
      drawLine(layout, line, MARGIN_X, y, 14, sand)
      y -= 22
    }
  }

  page.drawText('leafcoaching.com', {
    x: MARGIN_X,
    y: 74,
    size: 9,
    font: layout.fonts.sans,
    color: sand,
    opacity: 0.7,
  })
}

/* -------------------------------------------------------------------------- */
/* Public API                                                                 */
/* -------------------------------------------------------------------------- */

export async function buildWorkbookPdf(input: WorkbookPdfInput): Promise<Uint8Array> {
  const title = sanitise(input.title).trim()
  const subtitle = sanitise(input.subtitle ?? '').trim()
  const content = input.content.replace(/\r\n/g, '\n').trim()

  if (!content) {
    throw new PdfDocumentError('There is no text to build the PDF from.')
  }
  if (!title) {
    throw new PdfDocumentError('The PDF needs a title.')
  }

  const doc = await PDFDocument.create()
  doc.setTitle(title)
  doc.setAuthor('Leaf Coaching CIC')
  doc.setSubject(subtitle || 'A Leaf Coaching resource')
  doc.setCreator('Leaf Coaching')
  doc.setProducer('Leaf Coaching')
  doc.setCreationDate(new Date())
  doc.setModificationDate(new Date())

  const fonts: Fonts = {
    serif: await doc.embedFont(StandardFonts.TimesRoman),
    serifBold: await doc.embedFont(StandardFonts.TimesRomanBold),
    serifItalic: await doc.embedFont(StandardFonts.TimesRomanItalic),
    sans: await doc.embedFont(StandardFonts.Helvetica),
    sansBold: await doc.embedFont(StandardFonts.HelveticaBold),
    sansItalic: await doc.embedFont(StandardFonts.HelveticaOblique),
  }

  const layout: Layout = {
    doc,
    fonts,
    title,
    page: doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]),
    y: PAGE_HEIGHT - MARGIN_TOP,
    pageNumber: 0,
  }

  drawCover(layout, title, subtitle)
  newContentPage(layout)
  drawBlocks(layout, content)

  return doc.save()
}
