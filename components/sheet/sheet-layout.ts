
export type CellMerge = {
  start: string
  end: string
}

export type CellMergeMap = Record<string, CellMerge>

export type CellLayout = {
  merges?: CellMergeMap
  wraps?: Record<string, boolean>
  textAreas?: Record<string, boolean>
}

export const SHEET_COLUMNS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("")
export const SHEET_ROWS = 100

export function parseAddress(address: string) {
  if (!/^[A-Z](?:[1-9]\d?|100)$/.test(address)) {
    throw new Error("Invalid cell address")
  }

  return {
    column: SHEET_COLUMNS.indexOf(address[0]),
    row: Number(address.slice(1)),
  }
}

export function normalizeRange(start: string, end: string) {
  const a = parseAddress(start)
  const b = parseAddress(end)

  const left = Math.min(a.column, b.column)
  const right = Math.max(a.column, b.column)

  const top = Math.min(a.row, b.row)
  const bottom = Math.max(a.row, b.row)

  return {
    left,
    right,
    top,
    bottom,

    start: SHEET_COLUMNS[left] + top,
    end: SHEET_COLUMNS[right] + bottom,

    colSpan: right - left + 1,
    rowSpan: bottom - top + 1,
  }
}

export function getRangeAddresses(
  start: string,
  end: string
): string[] {
  const range = normalizeRange(start, end)
  const result: string[] = []

  for (let row = range.top; row <= range.bottom; row++) {
    for (
      let column = range.left;
      column <= range.right;
      column++
    ) {
      result.push(SHEET_COLUMNS[column] + row)
    }
  }

  return result
}

export function rangesOverlap(
  first: CellMerge,
  second: CellMerge
) {
  const a = normalizeRange(first.start, first.end)
  const b = normalizeRange(second.start, second.end)

  return (
    a.left <= b.right &&
    a.right >= b.left &&
    a.top <= b.bottom &&
    a.bottom >= b.top
  )
}

export function findMergedCell(
  merges: CellMergeMap | undefined,
  address: string
) {
  const position = parseAddress(address)

  for (const merge of Object.values(merges ?? {})) {
    const range = normalizeRange(merge.start, merge.end)

    if (
      position.column >= range.left &&
      position.column <= range.right &&
      position.row >= range.top &&
      position.row <= range.bottom
    ) {
      return {
        ...range,
        anchor: range.start,
        isAnchor: address === range.start,
        covered: address !== range.start,
      }
    }
  }

  return null
}

export function resolveCellAddress(
  merges: CellMergeMap | undefined,
  address: string
) {
  return findMergedCell(merges, address)?.anchor ?? address
}

export function getCellSpan(
  merges: CellMergeMap | undefined,
  address: string
) {
  const merge = findMergedCell(merges, address)

  return {
    colSpan: merge?.colSpan ?? 1,
    rowSpan: merge?.rowSpan ?? 1,
    hidden: merge?.covered ?? false,
    anchor: merge?.anchor ?? address,
  }
}

export function mergeCells(
  merges: CellMergeMap | undefined,
  start: string,
  end: string
): CellMergeMap {
  const range = normalizeRange(start, end)

  if (range.start === range.end) {
    return { ...merges }
  }

  const next = { ...merges }

  const newMerge = {
    start: range.start,
    end: range.end,
  }

  for (const existing of Object.values(next)) {
    if (rangesOverlap(existing, newMerge)) {
      throw new Error(
        "ရွေးထားသော ဆဲလ်တွင် ပေါင်းစည်းထားသော ဆဲလ်ရှိနေပါသည်။"
      )
    }
  }

  next[range.start] = newMerge

  return next
}

export function mergeAcross(
  merges: CellMergeMap | undefined,
  start: string,
  end: string
): CellMergeMap {
  const range = normalizeRange(start, end)

  let next = { ...merges }

  for (let row = range.top; row <= range.bottom; row++) {
    const first = SHEET_COLUMNS[range.left] + row
    const last = SHEET_COLUMNS[range.right] + row

    next = mergeCells(next, first, last)
  }

  return next
}

export function unmergeCells(
  merges: CellMergeMap | undefined,
  addresses: string[]
): CellMergeMap {
  const next = { ...merges }

  for (const address of addresses) {
    const merge = findMergedCell(next, address)

    if (merge) {
      delete next[merge.anchor]
    }
  }

  return next
}

export function toggleCellLayout(
  current: Record<string, boolean> | undefined,
  addresses: string[],
  enabled: boolean
) {
  const next = { ...current }

  for (const address of addresses) {
    if (enabled) {
      next[address] = true
    } else {
      delete next[address]
    }
  }

  return next
}

export function getMergedWidth(
  merges: CellMergeMap | undefined,
  address: string,
  widths: Record<string, number> = {},
  defaultWidth = 110
) {
  const merge = findMergedCell(merges, address)

  if (!merge) {
    return widths[address[0]] ?? defaultWidth
  }

  let width = 0

  for (
    let column = merge.left;
    column <= merge.right;
    column++
  ) {
    width += widths[SHEET_COLUMNS[column]] ?? defaultWidth
  }

  return width
}

export function getMergedHeight(
  merges: CellMergeMap | undefined,
  address: string,
  heights: Record<string, number> = {},
  defaultHeight = 32
) {
  const merge = findMergedCell(merges, address)

  if (!merge) {
    return heights[address.slice(1)] ?? defaultHeight
  }

  let height = 0

  for (let row = merge.top; row <= merge.bottom; row++) {
    height += heights[String(row)] ?? defaultHeight
  }

  return height
}

export function calculateTextHeight(
  text: string,
  width: number,
  fontSize = 14,
  fontFamily = "Noto Sans Myanmar, sans-serif"
) {
  if (typeof document === "undefined") {
    return 32
  }

  const element = document.createElement("div")

  Object.assign(element.style, {
    position: "fixed",
    visibility: "hidden",
    pointerEvents: "none",
    boxSizing: "border-box",
    width: `${Math.max(20, width - 14)}px`,
    fontSize: `${fontSize}px`,
    fontFamily,
    lineHeight: "1.6",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    wordBreak: "normal",
    padding: "0",
    margin: "0",
  })

  element.textContent = text || " "

  document.body.appendChild(element)

  try {
    return Math.max(
      32,
      Math.ceil(element.getBoundingClientRect().height) + 16
    )
  } finally {
    element.remove()
  }
}

export function validateMerges(value: unknown): boolean {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value)
  ) {
    return false
  }

  const ranges: CellMerge[] = []

  try {
    for (const [key, entry] of Object.entries(value)) {
      if (
        !entry ||
        typeof entry !== "object" ||
        typeof entry.start !== "string" ||
        typeof entry.end !== "string"
      ) {
        return false
      }

      const range = normalizeRange(entry.start, entry.end)

      if (
        key !== range.start ||
        entry.start !== range.start ||
        entry.end !== range.end ||
        range.start === range.end
      ) {
        return false
      }

      const merge = {
        start: range.start,
        end: range.end,
      }

      if (
        ranges.some((item) => rangesOverlap(item, merge))
      ) {
        return false
      }

      ranges.push(merge)
    }

    return true
  } catch {
    return false
  }
}
