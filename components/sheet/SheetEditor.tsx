'use client'

import { useEffect, useRef, useState, type ReactNode, type PointerEvent } from 'react'

import { Button } from "@/components/ui/button"
import { saveCloudWorkbook } from '@/lib/workbook-api'
import SheetLayoutTools, { type MergeMode } from './Sheetlayouttools'
import {
  type CellLayout, type CellMergeMap, normalizeRange, getRangeAddresses,
  findMergedCell, resolveCellAddress, getCellSpan, mergeCells, mergeAcross,
  unmergeCells, toggleCellLayout, getMergedWidth, calculateTextHeight, validateMerges,
} from './sheet-layout'

import { Calendar } from "@/components/ui/calendar"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

const columns = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

const rows = Array.from({ length: 100 }, (_, index) => index + 1)

function rangeAddresses(start: string, end: string) {
  const first = columns.indexOf(start[0])
  const last = columns.indexOf(end[0])
  const top = Math.min(Number(start.slice(1)), Number(end.slice(1)))
  const bottom = Math.max(Number(start.slice(1)), Number(end.slice(1)))
  return rows.slice(top - 1, bottom).flatMap((row) =>
    columns.slice(Math.min(first, last), Math.max(first, last) + 1).map((column) => column + row))
}

type Cells = Record<string, string>

const operators = [
  { value: '+', label: 'ပေါင်း', icon: '+' },
  { value: '-', label: 'နုတ်', icon: '−' },
  { value: '*', label: 'မြှောက်', icon: '×' },
  { value: '/', label: 'စား', icon: '÷' },
  { value: 'COUNT', label: 'ဂဏန်းဆဲလ် ရေတွက်ရန်', icon: 'COUNT' },
  { value: 'MAX', label: 'အကြီးဆုံးတန်ဖိုး', icon: 'MAX' },
  { value: 'MIN', label: 'အငယ်ဆုံးတန်ဖိုး', icon: 'MIN' },
] as const
type Operator = (typeof operators)[number]['value']
type FormulaDraft = { target: string; operator: Operator; operands: string[]; reviewing?: boolean }

function isAggregate(operator: Operator) {
  return operator === 'COUNT' || operator === 'MAX' || operator === 'MIN'
}

function draftFormula(draft: FormulaDraft) {
  return isAggregate(draft.operator)
    ? '=' + draft.operator + '(' + draft.operands.join(',') + ')'
    : '=' + draft.operands.join(draft.operator)
}

function display(cells: Cells, address: string, visited = new Set<string>()): string {
  const raw = cells[address] ?? ''
  if (!raw.startsWith('=')) return raw
  if (visited.has(address)) return '#CYCLE!'
  const next = new Set(visited).add(address)
  const formula = raw.slice(1).trim().toUpperCase()
  if (/^[A-Z]\d+$/.test(formula)) {
    return /^[A-Z](?:[1-9]\d?|100)$/.test(formula) ? display(cells, formula, next) || '0' : '#REF!'
  }
  const list = /^(COUNT|MAX|MIN)\(([^()]+)\)$/.exec(formula)
  if (list) {
    const addresses = list[2].split(',').map((address) => address.trim())
    if (addresses.every((address) => cellAddress.test(address))) {
      const numbers: number[] = []
      for (const key of addresses) {
        const value = display(cells, key, next)
        if (cells[key]?.startsWith('=') && value.startsWith('#')) return value
        if (value.trim() && Number.isFinite(Number(value))) numbers.push(Number(value))
      }
      if (list[1] === 'COUNT') return String(numbers.length)
      if (!numbers.length) return '0'
      return String(list[1] === 'MAX' ? Math.max(...numbers) : Math.min(...numbers))
    }
  }
  const parts = formula.split(/\s*([+*/-])\s*/)
  const operator = parts[1]
  if (parts.length >= 3 && parts.every((part, index) =>
    index % 2 ? part === operator : /^[A-Z](?:[1-9]\d?|100)$/.test(part))) {
    let result = 0
    for (let index = 0; index < parts.length; index += 2) {
      const key = parts[index]
      const value = display(cells, key, next)
      if (cells[key]?.startsWith('=') && value.startsWith('#')) return value
      const number = Number(value)
      if (!Number.isFinite(number)) return '#VALUE!'
      if (index === 0) result = number
      else if (operator === '+') result += number
      else if (operator === '-') result -= number
      else if (operator === '*') result *= number
      else if (number === 0) return '#DIV/0!'
      else result /= number
      if (!Number.isFinite(result)) return '#NUM!'
    }
    return String(result)
  }
  const match = /^(SUM|AVERAGE|MIN|MAX|COUNT)\(([A-Z])([1-9]\d?|100):([A-Z])([1-9]\d?|100)\)$/.exec(formula)
  if (!match) return '#FORMULA!'
  const [, operation, startColumn, startRow, endColumn, endRow] = match
  const first = columns.indexOf(startColumn)
  const last = columns.indexOf(endColumn)
  const numbers: number[] = []
  for (const column of columns.slice(Math.min(first, last), Math.max(first, last) + 1)) {
    for (let row = Math.min(+startRow, +endRow); row <= Math.max(+startRow, +endRow); row++) {
      const key = column + row
      const value = display(cells, key, next)
      if (cells[key]?.startsWith('=') && value.startsWith('#')) return value
      if (value.trim() && Number.isFinite(Number(value))) numbers.push(Number(value))
    }
  }
  const sum = numbers.reduce((total, value) => total + value, 0)
  switch (operation) {
    case 'COUNT': return String(numbers.length)
    case 'MIN': return String(numbers.length ? Math.min(...numbers) : 0)
    case 'MAX': return String(numbers.length ? Math.max(...numbers) : 0)
    case 'AVERAGE': return numbers.length ? String(sum / numbers.length) : '#DIV/0!'
    default: return String(sum)
  }

}

const numberFormats = {
  percent: new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 2 }),
  MMK: new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }),
  USD: new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }),
  THB: new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB' }),
  JPY: new Intl.NumberFormat('en-US', { style: 'currency', currency: 'JPY' }),

}

const dateFormats = {
  date: new Intl.DateTimeFormat('en-GB', { dateStyle: 'short', timeZone: 'UTC' }),
  time: new Intl.DateTimeFormat('en-GB', { timeStyle: 'medium', timeZone: 'UTC' }),
  datetime: new Intl.DateTimeFormat('en-GB', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'UTC' }),

}

type CellFormat = keyof typeof numberFormats | keyof typeof dateFormats

function formatCell(value: string, format?: CellFormat): string {
  const input = value.trim()
  if (!format || !input) return value
  if (format === 'date' || format === 'time' || format === 'datetime') {
    const match = /^(\d{4}-\d{2}-\d{2})(?:[T ]((?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?))?$/.exec(input)
    const timeOnly = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(input)
    if ((format === 'date' && !match) ||
        (format === 'time' && !timeOnly && !match?.[2]) ||
        (format === 'datetime' && !match?.[2])) return value
    const day = match?.[1] ?? '1970-01-01'
    const time = match?.[2] ?? (timeOnly ? input : '00:00')
    const date = new Date(day + 'T' + time + 'Z')
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day) return value
    return dateFormats[format].format(date)
  }
  const number = Number(input)
  return Number.isFinite(number)
    ? numberFormats[format].format(number) + (format === 'MMK' ? ' ကျပ်' : '')
    : value

}

const fontFamilies = {
  default: 'inherit',
  myanmar: '"Noto Sans Myanmar", "Pyidaungsu", "Myanmar Text", sans-serif',
  sans: 'Arial, sans-serif',
  serif: 'Georgia, serif',
  mono: 'Consolas, monospace',

}

type CellFont = { family?: keyof typeof fontFamilies; size?: number; color?: string; bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean }

const fontSizes = [10, 12, 14, 16, 18, 20, 24, 28, 32]

const fontToggles = [
  { key: 'bold', icon: 'B', label: 'စာလုံးထူ' },
  { key: 'italic', icon: 'I', label: 'စာလုံးစောင်း' },
  { key: 'underline', icon: 'U', label: 'မျဉ်းသား' },
  { key: 'strike', icon: 'S', label: 'စာလုံးဖြတ်မျဉ်း' },

] as const

const alignments = [
  { value: 'left', label: 'ဘယ်ညှိ', icon: 'M3 5h18M3 10h12M3 15h18M3 20h12' },
  { value: 'center', label: 'အလယ်ညှိ', icon: 'M3 5h18M6 10h12M3 15h18M6 20h12' },
  { value: 'right', label: 'ညာညှိ', icon: 'M3 5h18M9 10h12M3 15h18M9 20h12' },
] as const
type CellAlignment = (typeof alignments)[number]['value']

type Sheet = CellLayout & { name: string; cells: Cells; rotations?: Record<string, number>; alignments?: Record<string, CellAlignment>; fills?: Record<string, string>; fonts?: Record<string, CellFont>; currencies?: Record<string, CellFormat>; widths?: Record<string, number>; heights?: Record<string, number> }

const workbookExtension = '.binhlaigsheet'
const workbookType = 'binhlaig-sheet'
const cellAddress = /^[A-Z](?:[1-9]\d?|100)$/
const hexColor = /^#[0-9a-f]{6}$/i

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validMap(value: unknown, key: RegExp, valid: (entry: unknown) => boolean): boolean {
  return isRecord(value) && Object.entries(value).every(([address, entry]) => key.test(address) && valid(entry))
}

function validFont(value: unknown): boolean {
  return isRecord(value) &&
    (value.family === undefined || typeof value.family === 'string' && Object.hasOwn(fontFamilies, value.family)) &&
    (value.size === undefined || typeof value.size === 'number' && fontSizes.includes(value.size)) &&
    (value.color === undefined || typeof value.color === 'string' && hexColor.test(value.color)) &&
    ['bold', 'italic', 'underline', 'strike'].every((key) => value[key] === undefined || typeof value[key] === 'boolean')
}

function readWorkbook(text: string): Sheet[] {
  const file: unknown = JSON.parse(text)
  if (!isRecord(file) || file.type !== workbookType || file.version !== 1 ||
      !Array.isArray(file.sheets) || !file.sheets.length) throw new Error('Invalid workbook')

  for (const sheet of file.sheets) {
    if (!isRecord(sheet) || typeof sheet.name !== 'string' || !sheet.name.trim() ||
        !validMap(sheet.cells, cellAddress, (value) => typeof value === 'string') ||
        (sheet.merges !== undefined && !validateMerges(sheet.merges)) ||
        (sheet.wraps !== undefined && !validMap(sheet.wraps, cellAddress, (value) => typeof value === 'boolean')) ||
        (sheet.textAreas !== undefined && !validMap(sheet.textAreas, cellAddress, (value) => typeof value === 'boolean')) ||
        (sheet.rotations !== undefined && !validMap(sheet.rotations, cellAddress, (value) =>
          typeof value === 'number' && Number.isInteger(value) && Math.abs(value) <= 90)) ||
        (sheet.alignments !== undefined && !validMap(sheet.alignments, cellAddress, (value) => alignments.some((item) => item.value === value))) ||
        (sheet.fills !== undefined && !validMap(sheet.fills, cellAddress, (value) => typeof value === 'string' && hexColor.test(value))) ||
        (sheet.fonts !== undefined && !validMap(sheet.fonts, cellAddress, validFont)) ||
        (sheet.currencies !== undefined && !validMap(sheet.currencies, cellAddress, (value) =>
          typeof value === 'string' && (Object.hasOwn(numberFormats, value) || Object.hasOwn(dateFormats, value)))) ||
        (sheet.widths !== undefined && !validMap(sheet.widths, /^[A-Z]$/, (value) => typeof value === 'number' && Number.isFinite(value) && value > 0)) ||
        (sheet.heights !== undefined && !validMap(sheet.heights, /^(?:[1-9]\d?|100)$/, (value) => typeof value === 'number' && Number.isFinite(value) && value > 0))) {
      throw new Error('Invalid sheet')
    }
    const checked = sheet as unknown as Sheet
    for (const merge of Object.values(checked.merges ?? {})) {
      if (getRangeAddresses(merge.start, merge.end).some(address =>
        address !== merge.start && !!checked.cells[address])) throw new Error('Covered cell contains data')
    }
  }
  return file.sheets as Sheet[]
}

const columnLimits = { min: 48, max: 600 }
const rowLimits = { min: 24, max: 1200 }
const defaultColumnWidth = 110
const defaultRowHeight = 32
const importSizeError = 'ဖိုင်တွင် A–Z ကော်လံ ၂၆ ခု သို့မဟုတ် အတန်း ၁၀၀ ထက် ပိုနေပါသည်။'

function addImportedCell(cells: Cells, row: number, column: number, value: string) {
  if (!value) return
  if (row > rows.length || column > columns.length) throw new RangeError(importSizeError)
  cells[columns[column - 1] + row] = value
}

function readCsv(source: string, name: string): Sheet[] {
  const text = source.replace(/^\uFEFF/, '')
  const cells: Cells = {}
  const fields = /("(?:""|[^"])*"|[^",\r\n]*)(,|\r\n|\r|\n|$)/y
  let row = 1
  let column = 1
  while (fields.lastIndex < text.length) {
    const match = fields.exec(text)
    if (!match || !match[0]) throw new Error('Invalid CSV')
    const [, raw, separator] = match
    const value = raw.startsWith('"') ? raw.slice(1, -1).replace(/""/g, '"') : raw
    addImportedCell(cells, row, column, value)
    if (separator === ',') column++
    else { row++; column = 1 }
  }
  return [{ name: name.replace(/\.csv$/i, '').trim() || 'CSV', cells }]
}

async function readExcel(file: File): Promise<Sheet[]> {
  const { default: ExcelJS } = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(await file.arrayBuffer())
  if (!workbook.worksheets.length) throw new Error('Empty workbook')
  return workbook.worksheets.map((worksheet) => {
    const cells: Cells = {}
    const merges: CellMergeMap = {}
    const wraps: Record<string, boolean> = {}
    const textAreas: Record<string, boolean> = {}
    const widths: Record<string, number> = {}
    const heights: Record<string, number> = {}
    const model = worksheet.model as unknown as { merges?: string[] }
    for (const reference of model.merges ?? []) {
      const [start, end] = reference.replace(/\$/g, '').split(':')
      if (!cellAddress.test(start) || !end || !cellAddress.test(end)) throw new RangeError(importSizeError)
      Object.assign(merges, mergeCells(merges, start, end))
    }
    for (const [index, column] of (worksheet.columns ?? []).entries()) {
      if (index >= columns.length) break
      if (column.width && Number.isFinite(column.width)) widths[columns[index]] = Math.max(columnLimits.min, Math.min(columnLimits.max, Math.round(column.width * 7)))
    }
    for (let rowNumber = 1; rowNumber <= Math.min(worksheet.rowCount, rows.length); rowNumber++) {
      const row = worksheet.getRow(rowNumber)
      if (row.height && Number.isFinite(row.height)) heights[String(rowNumber)] = Math.max(rowLimits.min, Math.min(rowLimits.max, Math.round(row.height / 0.75)))
    }
    worksheet.eachRow((row, rowNumber) => {
      row.eachCell((cell, columnNumber) => {
        if (cell.type === ExcelJS.ValueType.Merge) return
        const value = cell.value
        const result = cell.formula ? cell.result : value
        const text = result instanceof Date ? result.toISOString().replace(/\.\d{3}Z$/, '')
          : cell.formula ? result == null ? '' : typeof result === 'object' && 'error' in result ? result.error : String(result)
          : cell.text
        addImportedCell(cells, rowNumber, columnNumber, text)
        if (rowNumber <= rows.length && columnNumber <= columns.length) {
          const address = columns[columnNumber - 1] + rowNumber
          if (cell.alignment?.wrapText || text.includes('\n')) wraps[address] = true
          if (text.includes('\n')) textAreas[address] = true
        }
      })
    })
    return { name: worksheet.name, cells, merges, wraps, textAreas, widths, heights }
  })
}

const storageKey = 'binhlaig-sheet-v1'

const initial: Sheet[] = [{ name: 'စာရွက် ၁', cells: {} }]

function calendarDay(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return year + '-' + month + '-' + day

}

interface SheetEditorProps {
  mode?: 'local' | 'cloud' | 'shared'
  shareToken?: string
  permission?: 'VIEW' | 'EDIT'
  userId?: string
  importMode?: boolean
  initialWorkbook?: { id: string; name: string; revision: number; data: unknown }
}

export default function SheetEditor(props: SheetEditorProps) {
  // Remount when switching editions or shared workbooks to avoid retaining a previous draft.
  const mode = props.mode ?? 'local'
  return <SheetEditorContent key={JSON.stringify([mode, props.shareToken ?? '', props.initialWorkbook?.id ?? ''])} {...props} mode={mode} />
}

function SheetEditorContent({ mode = 'local', userId, importMode = false, initialWorkbook, shareToken, permission }: SheetEditorProps) {
  const isCloud = mode === 'cloud'
  const isShared = mode === 'shared'
  const isRemote = isCloud || isShared
  const readOnly = isShared && permission !== 'EDIT'
  const [workbookId, setWorkbookId] = useState<string | null>(null)
  const [workbookName, setWorkbookName] = useState('')
  const [revision, setRevision] = useState(0)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const changeVersion = useRef(0)
  const [sheets, setSheets] = useState(initial)
  const [sizeDialogOpen, setSizeDialogOpen] = useState(false)
  const [range, setRange] = useState<{ start: string; end: string } | null>(null)
  const [formulaDraft, setFormulaDraft] = useState<FormulaDraft | null>(null)
  const [active, setActive] = useState(0)
  const [cell, setCell] = useState('A1')
  const [ready, setReady] = useState(false)
  const [status, setStatus] = useState('စာရင်း ဖွင့်နေသည်…')
  const fileInput = useRef<HTMLInputElement>(null)
  const toolbar = useRef<HTMLElement>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerMonth, setPickerMonth] = useState<Date | null>(null)
  const [pickerDate, setPickerDate] = useState<Date>()
  const [pickerTime, setPickerTime] = useState('')
  const deleteDialog = useRef<HTMLDialogElement>(null)
  const [deleteIndex, setDeleteIndex] = useState<number | null>(null)
  const editor = useRef<HTMLInputElement | HTMLTextAreaElement>(null)
  const [editingArea, setEditingArea] = useState<{ sheet: number; address: string } | null>(null)
  const drag = useRef<{ pointer: number; origin: number; size: number } | null>(null)
  const [resize, setResize] = useState<{ axis: 'widths' | 'heights'; key: string; size: number } | null>(null)
  const sheet = sheets[active]
  const width = (column: string) => resize?.axis === 'widths' && resize.key === column
    ? resize.size : sheet.widths?.[column] ?? defaultColumnWidth
  const height = (row: number) => resize?.axis === 'heights' && resize.key === String(row)
    ? resize.size : sheet.heights?.[row] ?? defaultRowHeight
  const rawSelection = range ? rangeAddresses(range.start, range.end) : [cell]
  const selectedAddresses = [...new Set(rawSelection.map(address => resolveCellAddress(sheet.merges, address)))]
  const selectedSet = new Set(selectedAddresses)
  const selectionMerged = rawSelection.some(address => !!findMergedCell(sheet.merges, address))
  const selectionWrapped = selectedAddresses.every(address => !!sheet.wraps?.[address])
  const selectionTextArea = selectedAddresses.every(address => !!sheet.textAreas?.[address])
  const multiline = !!sheet.textAreas?.[cell] || (sheet.cells[cell] ?? '').includes('\n')
  const raw = sheet.cells[cell] ?? ''
  const selectedFont = sheet.fonts?.[cell]
  const cellFormat = sheet.currencies?.[cell]
  const pickerType = cellFormat === 'datetime' ? 'datetime-local'
    : cellFormat === 'date' || cellFormat === 'time' ? cellFormat : null
  function shiftPickerMonth(offset: number) {
    setPickerMonth((current) => {
      if (!current) return current
      const next = new Date(current)
      next.setDate(1)
      next.setMonth(next.getMonth() + offset)
      return next
    })
  }
  function openDatePicker() {
    if (readOnly || !pickerType) return
    const value = raw.trim().replace(' ', 'T')
    const [day, time] = value.split('T')
    const date = /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(day + 'T12:00:00') : undefined
    const selected = date && Number.isFinite(date.getTime()) && calendarDay(date) === day ? date : undefined
    setPickerDate(selected)
    setPickerMonth(selected ?? new Date())
    setPickerTime(pickerType === 'time' ? time ?? value : time ?? '')
    setPickerOpen(true)
  }
  useEffect(() => {
    if (isShared && (!shareToken || !/^[A-Za-z0-9_-]{43}$/.test(shareToken) ||
        (permission !== 'VIEW' && permission !== 'EDIT') || !initialWorkbook)) {
      setReady(false)
      setStatus('Shared workbook မရရှိပါ။ Link ကို ပြန်ဖွင့်ပါ။')
      return
    }
    if (isRemote && initialWorkbook) {
      setReady(false)
      try {
        const workbook = readWorkbook(JSON.stringify(initialWorkbook.data))
        setSheets(workbook)
        setWorkbookId(initialWorkbook.id)
        setWorkbookName(initialWorkbook.name)
        setRevision(initialWorkbook.revision)
        setActive(0)
        setCell('A1')
        setRange(null)
        setFormulaDraft(null)
        changeVersion.current = 0
        setStatus(isShared ? (readOnly ? 'Shared workbook · View only' : 'Shared workbook · Can edit') : 'Database မှ ဖိုင်ဖွင့်ပြီးပါပြီ')
        setReady(true)
      } catch {
        setStatus(isShared ? 'Shared workbook format မမှန်ပါ။' : 'Database file format မမှန်ပါ။ Office Files သို့ ပြန်သွားပါ။')
        // Never enable Save for an invalid or partially loaded workbook.
      }
      return
    }
    // Shared sessions must never fall back to device storage or import.
    if (isShared) {
      setReady(false)
      setStatus('Shared workbook မရရှိပါ။ Link ကို ပြန်ဖွင့်ပါ။')
      return
    }
    if (importMode) {
      const pendingKey = isCloud ? 'pending' : 'pending-free'
      let cancelled = false
      setReady(false)
      setStatus('File ဖွင့်နေသည်…')

      // Keep the existing Free Edition draft when the selected file cannot be opened.
      function restoreLocalDraft() {
        if (mode !== 'local' || cancelled) return
        try {
          const saved = localStorage.getItem(storageKey)
          if (saved) {
            const workbook = readWorkbook(JSON.stringify({
              type: workbookType, version: 1, sheets: JSON.parse(saved),
            }))
            setSheets(workbook)
            setActive(0)
            setCell('A1')
            setRange(null)
            setFormulaDraft(null)
          }
        } catch {
          // Do not overwrite an unreadable draft automatically.
        }
      }

      async function loadImportedFile() {
        let db: IDBDatabase | undefined
        try {
          db = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open('binhlaig-file-import', 1)
            request.onupgradeneeded = () => {
              if (!request.result.objectStoreNames.contains('files')) {
                request.result.createObjectStore('files')
              }
            }
            request.onsuccess = () => resolve(request.result)
            request.onerror = () => reject(request.error)
          })
          if (cancelled) return
          const file = await new Promise<File | undefined>((resolve, reject) => {
            const request = db!.transaction('files', 'readonly').objectStore('files').get(pendingKey)
            request.onsuccess = () => resolve(request.result)
            request.onerror = () => reject(request.error)
          })
          if (cancelled) return
          if (!(file instanceof File)) {
            restoreLocalDraft()
            setStatus(isCloud ? 'Import File ကို နှိပ်ပြီး ဖိုင်ရွေးပါ။' : 'Open File ကို နှိပ်ပြီး ဖိုင်ရွေးပါ။')
            return
          }
          const workbook = /\.xlsx$/i.test(file.name)
            ? await readExcel(file)
            : /\.csv$/i.test(file.name)
              ? readCsv(await file.text(), file.name)
              : readWorkbook(await file.text())
          if (cancelled) return
          // Persist the validated Free Edition import before deleting the temporary file.
          // If storage is unavailable, keep the imported workbook open and retain the file.
          let localSaved = false
          if (mode === 'local') {
            try {
              localStorage.setItem(storageKey, JSON.stringify(workbook))
              localSaved = true
            } catch {
              // The workbook can still be exported manually from the editor.
            }
          }
          setSheets(workbook)
          setActive(0)
          setCell('A1')
          setRange(null)
          setFormulaDraft(null)
          setWorkbookId(null)
          setRevision(0)
          setWorkbookName(file.name.replace(/\.(binhlaigsheet|xlsx|csv)$/i, ''))
          changeVersion.current += 1
          setStatus(isCloud
            ? 'File ဖွင့်ပြီးပါပြီ။ မသိမ်းရသေးပါ။'
            : localSaved
              ? 'File ဖွင့်ပြီး ဤစက်တွင် သိမ်းထားသည်'
              : 'File ဖွင့်ပြီးပါပြီ။ ဤစက်တွင် သိမ်းမရပါ။ Download လုပ်ထားပါ။')
          if (!isCloud && !localSaved) return
          // Remove the temporary handoff only after parsing and local persistence succeed.
          await new Promise<void>((resolve, reject) => {
            const tx = db!.transaction('files', 'readwrite')
            tx.oncomplete = () => resolve()
            tx.onerror = () => reject(tx.error)
            tx.onabort = () => reject(tx.error)
            tx.objectStore('files').delete(pendingKey)
          }).catch(() => {
            if (!cancelled) setStatus(isCloud
              ? 'File ဖွင့်ပြီးပါပြီ။ ယာယီဖိုင် မရှင်းနိုင်ပါ။ မသိမ်းရသေးပါ။'
              : 'ဤစက်တွင် သိမ်းပြီးပါပြီ။ ယာယီဖိုင် မရှင်းနိုင်ပါ။')
          })
        } catch (error) {
          if (!cancelled) {
            restoreLocalDraft()
            setStatus(error instanceof RangeError && error.message === importSizeError
              ? error.message : 'File ဖွင့်၍မရပါ။ ထပ်မံရွေးချယ်ပါ။')
          }
        } finally {
          db?.close()
          if (!cancelled) setReady(true)
        }
      }
      void loadImportedFile()
      return () => { cancelled = true }
    }
    if (isCloud) {
      setReady(true)
      setStatus('စာရင်းအသစ်')
      return
    }
    if (mode !== 'local') return
    try {
      const saved = localStorage.getItem(storageKey)
      if (saved) setSheets(readWorkbook(JSON.stringify({ type: workbookType, version: 1, sheets: JSON.parse(saved) })))
      setStatus('ဤစက်တွင် သိမ်းထားသည်')
    } catch {
      setStatus('သိမ်းထားသော စာရင်းကို ဖွင့်မရပါ')
    } finally {
      setReady(true)
    }
  }, [isCloud, isShared, isRemote, readOnly, importMode, initialWorkbook, shareToken, permission, mode])

  function save(workbook: Sheet[]) {
    if (readOnly || !ready) return
    setSheets(workbook)
    changeVersion.current += 1
    if (isRemote) {
      setStatus('မသိမ်းရသေးပါ')
      return
    }
    if (mode !== 'local') return
    try {
      localStorage.setItem(storageKey, JSON.stringify(workbook))
      setStatus('ဤစက်တွင် သိမ်းထားသည်')
    } catch {
      setStatus('ဤစက်တွင် သိမ်းမရပါ')
    }
  }

  function resizeHandle(axis: 'widths' | 'heights', key: string, size: number) {
    if (readOnly) return null
    const horizontal = axis === 'widths'
    const label = horizontal ? 'Column ' + key + ' width' : 'Row ' + key + ' height'
    const { min, max } = horizontal ? columnLimits : rowLimits
    const fallback = horizontal ? defaultColumnWidth : defaultRowHeight
    const clamp = (value: number) => Math.round(Math.max(min, Math.min(max, value)))
    const coordinate = (event: PointerEvent<HTMLButtonElement>) => horizontal ? event.clientX : event.clientY
    function commit(value: number) {
      save(sheets.map((item, index) => index === active
        ? { ...item, [axis]: { ...item[axis], [key]: clamp(value) } } : item))
    }
    return <button type="button" className={'resize-handle ' + (horizontal ? 'column-resize' : 'row-resize')}
      aria-label={label + ', ' + size + ' pixels'} title={label + ' · Drag to resize · Double-click to reset'}
      onPointerDown={(event) => {
        if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0) || drag.current) return
        if (event.pointerType === 'mouse') event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { pointer: event.pointerId, origin: coordinate(event), size }
      }}
      onPointerMove={(event) => {
        const start = drag.current
        if (start?.pointer !== event.pointerId) return
        setResize({ axis, key, size: clamp(start.size + coordinate(event) - start.origin) })
      }}
      onPointerUp={(event) => {
        const start = drag.current
        if (start?.pointer !== event.pointerId) return
        const next = clamp(start.size + coordinate(event) - start.origin)
        drag.current = null
        setResize(null)
        if (next !== start.size) commit(next)
      }}
      onLostPointerCapture={(event) => {
        if (drag.current?.pointer !== event.pointerId) return
        drag.current = null
        setResize(null)
      }}
      onDoubleClick={() => commit(fallback)}
      onKeyDown={(event) => {
        const increase = horizontal ? 'ArrowRight' : 'ArrowDown'
        const decrease = horizontal ? 'ArrowLeft' : 'ArrowUp'
        if (![increase, decrease, 'Home'].includes(event.key)) return
        event.preventDefault()
        commit(event.key === 'Home' ? fallback : size + (event.key === increase ? 8 : -8))
      }} />
  }
  function saveActive(next: Sheet) {
    save(sheets.map((item, index) => index === active ? next : item))
  }

  // Grow only, so existing manually resized rows are never reduced automatically.
  function fitTextRows(next: Sheet, addresses: string[]): Sheet {
    const heights = { ...next.heights }
    for (const address of new Set(addresses.map(a => resolveCellAddress(next.merges, a)))) {
      if (!next.wraps?.[address] && !next.textAreas?.[address] && !next.cells[address]?.includes('\n')) continue
      const merge = findMergedCell(next.merges, address)
      const top = merge?.top ?? Number(address.slice(1))
      const bottom = merge?.bottom ?? top
      const font = next.fonts?.[address]
      const text = formatCell(display(next.cells, address), next.currencies?.[address])
      const required = Math.max(next.textAreas?.[address] ? 96 : defaultRowHeight,
        calculateTextHeight(text, getMergedWidth(next.merges, address, next.widths, defaultColumnWidth),
          font?.size ?? 14, font?.family ? fontFamilies[font.family] : 'system-ui, sans-serif'))
      let available = 0
      for (let row = top; row <= bottom; row++) available += heights[String(row)] ?? defaultRowHeight
      let extra = required - available
      for (let row = bottom; row >= top && extra > 0; row--) {
        const key = String(row)
        const old = heights[key] ?? defaultRowHeight
        const growth = Math.max(0, Math.min(rowLimits.max - old, extra))
        heights[key] = old + growth
        extra -= growth
      }
    }
    return { ...next, heights }
  }

  function applyLayoutMerge(mode: MergeMode) {
    if (readOnly || !range || formulaDraft) return
    try {
      const bounds = normalizeRange(range.start, range.end)
      if (mode === 'across' && bounds.colSpan < 2) return
      const merges = mode === 'across'
        ? mergeAcross(sheet.merges, bounds.start, bounds.end)
        : mergeCells(sheet.merges, bounds.start, bounds.end)
      const added = Object.values(merges).filter(item => !sheet.merges?.[item.start])
      if (!added.length) return
      // Never silently discard non-anchor values (including formulas).
      for (const item of added) {
        if (getRangeAddresses(item.start, item.end).some(address => address !== item.start && !!sheet.cells[address])) {
          window.alert('ပေါင်းမည့် ဆဲလ်များထဲတွင် စာသား သို့မဟုတ် တန်ဖိုးရှိနေပါသည်။ ပထမဆဲလ်မှလွဲ၍ အခြားဆဲလ်များကို အရင်ရှင်းပါ။')
          return
        }
      }
      const alignments = { ...sheet.alignments }
      if (mode === 'center') for (const item of added) alignments[item.start] = 'center'
      saveActive(fitTextRows({ ...sheet, merges, alignments }, added.map(item => item.start)))
      setCell(bounds.start)
      setRange(null)
      setEditingArea(null)
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Merge Cells failed')
    }
  }

  function applyLayoutUnmerge() {
    if (readOnly || formulaDraft) return
    saveActive({ ...sheet, merges: unmergeCells(sheet.merges, rawSelection) })
    setRange(null)
    setEditingArea(null)
  }

  function applyLayoutWrap(enabled: boolean) {
    if (readOnly || formulaDraft) return
    const wraps = toggleCellLayout(sheet.wraps, selectedAddresses, enabled)
    // Text Area cells always wrap.
    for (const address of selectedAddresses) if (sheet.textAreas?.[address]) wraps[address] = true
    const next = { ...sheet, wraps }
    saveActive(enabled ? fitTextRows(next, selectedAddresses) : next)
  }

  function applyLayoutTextArea(enabled: boolean) {
    if (readOnly || formulaDraft) return
    const textAreas = toggleCellLayout(sheet.textAreas, selectedAddresses, enabled)
    const wraps = enabled ? toggleCellLayout(sheet.wraps, selectedAddresses, true) : sheet.wraps
    const next = { ...sheet, textAreas, wraps }
    saveActive(enabled ? fitTextRows(next, selectedAddresses) : next)
    setEditingArea(null)
  }

  function focusCellEditor(address = cell) {
    if (readOnly) return
    if (sheet.textAreas?.[address] || sheet.cells[address]?.includes('\n')) {
      setEditingArea({ sheet: active, address })
    } else {
      editor.current?.focus()
      editor.current?.select()
    }
  }

  function update(changes: Cells) {
    if (readOnly) return
    const cells = { ...sheet.cells }
    const changed: string[] = []
    for (const [address, value] of Object.entries(changes)) {
      // Bulk paste must not overwrite the anchor through a covered coordinate.
      if (getCellSpan(sheet.merges, address).hidden) continue
      if (value) cells[address] = value
      else delete cells[address]
      changed.push(address)
    }
    saveActive(fitTextRows({ ...sheet, cells }, changed))
  }
  function editRange(value: string) {
    update(Object.fromEntries(selectedAddresses.map((address) => [address, value])))
  }

  function fillSeries() {
    if (selectionMerged || !range || selectedAddresses.length < 3 ||
        (range.start[0] !== range.end[0] && range.start.slice(1) !== range.end.slice(1))) return
    const seeds = selectedAddresses.slice(0, 2).map((address) =>
      (sheet.cells[address] ?? '').trim().replace(/[၀-၉]/g, (digit) => String(digit.charCodeAt(0) - 0x1040)))
    if (seeds.some((value) => !/^[+-]?\d+$/.test(value))) {
      window.alert('ရွေးထားသော အကွက်၏ ပထမဆဲလ်နှစ်ခုတွင် ကိန်းပြည့်နှစ်ခု ရေးပါ။')
      return
    }
    const [first, second] = seeds.map(Number)
    const step = second - first
    const changes: Cells = {}
    for (let index = 2; index < selectedAddresses.length; index++) {
      const value = second + (index - 1) * step
      if (![first, second, step, value].every(Number.isSafeInteger)) {
        window.alert('အစဉ်လိုက်ဖြည့်မည့် ဂဏန်းတန်ဖိုး ကြီးလွန်းပါသည်။')
        return
      }
      changes[selectedAddresses[index]] = String(value)
    }
    if (Object.keys(changes).some((address) => sheet.cells[address]) &&
        !window.confirm('ရှိပြီးသား ဆဲလ်တန်ဖိုးများကို အစားထိုးမလား။')) return
    update(changes)
  }

  function move(column: number, row: number) {
    setRange(null)
    setEditingArea(null)
    const current = findMergedCell(sheet.merges, cell)
    if (current) {
      if (column > current.left && row === current.top) column = current.right + 1
      if (row > current.top && column === current.left) row = current.bottom + 1
    }
    const address = columns[Math.max(0, Math.min(25, column))] + Math.max(1, Math.min(100, row))
    const next = resolveCellAddress(sheet.merges, address)
    setCell(next)
    document.getElementById(next)?.focus()
  }
  // Keep the existing storage field so saved currency choices load unchanged.
  function setCellFormat(format: CellFormat | '') {
    const currencies = { ...sheet.currencies }
    for (const address of selectedAddresses) {
      if (format) currencies[address] = format
      else delete currencies[address]
    }
    save(sheets.map((item, index) => index === active ? { ...item, currencies } : item))
  }
  function setCellFont(style: CellFont | null) {
    const fonts = { ...sheet.fonts }
    for (const address of selectedAddresses) {
      if (style) fonts[address] = { ...fonts[address], ...style }
      else delete fonts[address]
    }
    save(sheets.map((item, index) => index === active ? { ...item, fonts } : item))
  }
  function setCellFill(color: string | null) {
    const fills = { ...sheet.fills }
    for (const address of selectedAddresses) {
      if (color !== null) fills[address] = color
      else delete fills[address]
    }
    save(sheets.map((item, index) => index === active ? { ...item, fills } : item))
  }

  useEffect(() => {
    function closeOutside(event: globalThis.PointerEvent) {
      const menu = toolbar.current?.querySelector<HTMLDetailsElement>("details[open]")
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [])

  function downloadFile(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = name
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  async function saveToDatabase(saveAs = false) {
    if (savingRef.current || !ready || readOnly) return
    if (isShared) {
      if (!saveAs) await saveSharedWorkbook()
      return
    }
    if (!isCloud || !userId) {
      window.alert('Session မရှိပါ။ ပြန်လည် Login ဝင်ပါ။')
      return
    }
    closeToolMenu()
    let name = workbookName
    if (!workbookId || saveAs) {
      name = window.prompt('သိမ်းမည့် ဖိုင်အမည်', workbookName || 'စာရင်းအသစ်')?.trim() || ''
      if (!name) return
    }
    name = name.replace(/\.binhlaigsheet$/i, '').trim()
    if (!name || name.length > 255) {
      window.alert('ဖိုင်အမည် မမှန်ကန်ပါ။')
      return
    }
    savingRef.current = true
    setSaving(true)
    setStatus('Database တွင် သိမ်းနေသည်...')
    const savedVersion = changeVersion.current
    try {
      const result = await saveCloudWorkbook({
        id: saveAs ? undefined : workbookId ?? undefined,
        name,
        revision: workbookId && !saveAs ? revision : undefined,
        data: { type: workbookType, version: 1, sheets },
      })
      if (!result || typeof result.id !== 'string' || !result.id ||
          typeof result.name !== 'string' || !Number.isSafeInteger(result.revision) || result.revision < 0) {
        throw new Error('Invalid server response.')
      }
      setWorkbookId(result.id)
      setWorkbookName(result.name)
      setRevision(result.revision)
      setStatus(changeVersion.current === savedVersion
        ? 'Database တွင် သိမ်းပြီးပါပြီ'
        : 'ပြောင်းလဲမှုအသစ်များ မသိမ်းရသေးပါ')
    } catch (error) {
      setStatus('Database တွင် သိမ်းမရပါ')
      window.alert(error instanceof Error ? error.message : 'စာရင်းသိမ်း၍ မရပါ။')
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  async function saveSharedWorkbook() {
    if (!isShared || readOnly || !ready || savingRef.current) return
    if (!shareToken || !/^[A-Za-z0-9_-]{43}$/.test(shareToken) || !workbookId) {
      setStatus('Share link မမှန်ပါ။')
      return
    }
    savingRef.current = true
    setSaving(true)
    setStatus('Shared workbook သိမ်းနေသည်…')
    const savedVersion = changeVersion.current
    try {
      const response = await fetch(`/api/share/${encodeURIComponent(shareToken)}`, {
        method: 'PUT',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          revision,
          data: { type: workbookType, version: 1, sheets: sheets.map(item => ({
            ...item, rotations: item.rotations ?? {}, alignments: item.alignments ?? {},
            fills: item.fills ?? {}, fonts: item.fonts ?? {}, currencies: item.currencies ?? {},
            widths: item.widths ?? {}, heights: item.heights ?? {},
          })) },
        }),
      })
      if (response.status === 409) throw new Error('အခြားသူက စာရင်းကို ပြင်ထားပါသည်။ လက်ရှိပြောင်းလဲမှုများကို မပျောက်စေဘဲ Owner နှင့် ညှိနှိုင်းပါ။')
      if ([401, 403, 404, 410].includes(response.status)) throw new Error('Share link ပိတ်ထားခြင်း၊ သက်တမ်းကုန်ခြင်း သို့မဟုတ် ပြင်ဆင်ခွင့်မရှိခြင်း ဖြစ်နိုင်ပါသည်။')
      if (!response.ok) throw new Error(`Shared save failed: HTTP ${response.status}`)
      const result: unknown = await response.json()
      if (!isRecord(result) || result.id !== workbookId || typeof result.revision !== 'number' ||
          !Number.isSafeInteger(result.revision) || result.revision <= revision) {
        throw new Error('Invalid save response. Database သိမ်းပြီး/မပြီး စစ်ဆေးရန် လိုပါသည်။')
      }
      setRevision(result.revision)
      setStatus(changeVersion.current === savedVersion ? 'Shared workbook သိမ်းပြီးပါပြီ' : 'ပြောင်းလဲမှုအသစ်များ မသိမ်းရသေးပါ')
    } catch (error) {
      setStatus('Shared workbook သိမ်းမရပါ · ပြောင်းလဲမှုများ Editor ထဲတွင် ရှိနေပါသည်')
      window.alert(error instanceof Error ? error.message : 'Shared save failed.')
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  function downloadWorkbook() {
    closeToolMenu()
    const name = window.prompt('သိမ်းမည့် ဖိုင်အမည်', 'Binhlaig Sheet')?.trim()
    if (!name) return
    const base = name.replace(/[<>:"/\\|?*]/g, '_').replace(/\.binhlaigsheet$/i, '').trim()
    const blob = new Blob([JSON.stringify({ type: workbookType, version: 1, sheets })], { type: 'application/json' })
    downloadFile(blob, (base || 'Binhlaig Sheet') + workbookExtension)
  }

  async function downloadExcel() {
    closeToolMenu()
    try {
      const { default: ExcelJS } = await import('exceljs')
      const workbook = new ExcelJS.Workbook()
      const usedNames = new Set<string>()
      const numberStyles: Partial<Record<CellFormat, string>> = {
        MMK: '#,##0.##" ကျပ်"', USD: '"$"#,##0.00', THB: '"฿"#,##0.00', JPY: '"¥"#,##0',
        percent: '0.##%', date: 'dd/mm/yyyy', time: 'hh:mm:ss', datetime: 'dd/mm/yyyy hh:mm:ss',
      }
      for (const sheet of sheets) {
        const base = sheet.name.replace(/[\[\]:*?/\\]/g, '_').trim().replace(/^'+|'+$/g, '').slice(0, 31).replace(/'+$/g, '') || 'Sheet'
        let name = base
        for (let suffix = 2; usedNames.has(name.toLowerCase()) || name.toLowerCase() === 'history'; suffix++) {
          const ending = ' (' + suffix + ')'
          name = base.slice(0, 31 - ending.length) + ending
        }
        usedNames.add(name.toLowerCase())
        const worksheet = workbook.addWorksheet(name)
        for (const [column, width] of Object.entries(sheet.widths ?? {})) worksheet.getColumn(column).width = width / 7
        for (const [row, height] of Object.entries(sheet.heights ?? {})) worksheet.getRow(Number(row)).height = height * 0.75
        const addresses = new Set([
          ...Object.keys(sheet.cells), ...Object.keys(sheet.currencies ?? {}), ...Object.keys(sheet.fonts ?? {}),
          ...Object.keys(sheet.fills ?? {}), ...Object.keys(sheet.alignments ?? {}), ...Object.keys(sheet.rotations ?? {}),
          ...Object.keys(sheet.wraps ?? {}), ...Object.keys(sheet.textAreas ?? {}), ...Object.keys(sheet.merges ?? {}),
        ])
        for (const address of addresses) {
          if (getCellSpan(sheet.merges, address).hidden) continue
          const cell = worksheet.getCell(address)
          const raw = sheet.cells[address]
          const format = sheet.currencies?.[address]
          const font = sheet.fonts?.[address]
          const fill = sheet.fills?.[address]
          const alignment = sheet.alignments?.[address]
          if (raw?.startsWith('=')) {
            const result = display(sheet.cells, address)
            cell.value = { formula: raw.slice(1), result: result.trim() && Number.isFinite(Number(result)) ? Number(result) : result }
          } else if (raw !== undefined) {
            const value = raw.trim()
            if ((format === 'date' || format === 'time' || format === 'datetime') && formatCell(raw, format) !== raw) {
              if (format === 'time') {
                const [hours, minutes, seconds = 0] = (value.split(/[T ]/)[1] ?? value).split(':').map(Number)
                cell.value = (hours * 3600 + minutes * 60 + seconds) / 86400
              } else {
                cell.value = new Date(format === 'date' ? value.slice(0, 10) + 'T00:00:00Z' : value.replace(' ', 'T') + 'Z')
              }
            } else {
              cell.value = !raw.includes('\n') && /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value) && value.replace(/[-.]/g, '').length <= 15
                ? Number(value) : raw
            }
          }
          if (format && numberStyles[format]) cell.numFmt = numberStyles[format]
          const rotation = sheet.rotations?.[address]
          const wrapText = !!sheet.wraps?.[address] || !!sheet.textAreas?.[address] || !!raw?.includes('\n')
          if (alignment || rotation || wrapText) cell.alignment = { horizontal: alignment, textRotation: rotation ? -rotation : undefined, wrapText, vertical: wrapText ? 'top' : undefined }
          if (fill) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + fill.slice(1) } }
          if (font) cell.font = {
            size: font.size === undefined ? undefined : font.size * 0.75,
            bold: font.bold, italic: font.italic, underline: font.underline, strike: font.strike,
            color: font.color ? { argb: 'FF' + font.color.slice(1) } : undefined,
          }
        }
        for (const merge of Object.values(sheet.merges ?? {})) worksheet.mergeCells(merge.start + ':' + merge.end)
      }
      const buffer = await workbook.xlsx.writeBuffer()
      downloadFile(new Blob([new Uint8Array(buffer)], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }), 'Binhlaig Sheet.xlsx')
    } catch {
      window.alert('Excel ဖိုင် ထုတ်မရပါ။ ထပ်စမ်းကြည့်ပါ။')
    }
  }

  async function openWorkbook(file: File) {
    if (isShared) return
    let workbook: Sheet[]
    try {
      if (/\.xlsx$/i.test(file.name)) workbook = await readExcel(file)
      else if (/\.csv$/i.test(file.name)) workbook = readCsv(await file.text(), file.name)
      else workbook = readWorkbook(await file.text())
    } catch (error) {
      window.alert(error instanceof RangeError && error.message === importSizeError
        ? error.message : 'ဖိုင်ကို ဖွင့်မရပါ။ .binhlaigsheet၊ .xlsx သို့မဟုတ် UTF-8 .csv ဖိုင်ကို ရွေးပါ။')
      return
    }
    if (!window.confirm('ဖိုင်ဖွင့်ပါက လက်ရှိစာရင်းကို အစားထိုးပါမည်။ ဆက်လုပ်မလား။')) return
    if (isCloud && savingRef.current) {
      window.alert('စာရင်းသိမ်းနေပါသည်။ ပြီးမှ ဖိုင်ဖွင့်ပါ။')
      return
    }
    if (isCloud) {
      setWorkbookId(null)
      setWorkbookName(file.name.replace(/\.[^.]+$/, ''))
      setRevision(0)
    }
    setEditingArea(null)
    setFormulaDraft(null)
    setRange(null)
    setActive(0)
    setCell('A1')
    save(workbook)
  }

  function closeToolMenu() {
    const menu = toolbar.current?.querySelector<HTMLDetailsElement>('details[open]')
    if (!menu) return
    menu.open = false
    menu.querySelector('summary')?.focus()
  }
  return (
    <main className="binhlaig-workbook">
      <style>{workbookCss}</style>
      <header>
        <span className="brand" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path d="M5 2h10l4 4v16H5z" fill="currentColor" />
            <path d="M15 2v5h4M8 11h8M8 15h8M12 10v9M8 19h8" stroke="white" />
          </svg>
        </span>
        <div><h1>{isRemote ? 'Binhlaig Office' : 'Binhlaig Sheet'}</h1><small>{isShared ? `${workbookName || 'Shared Workbook'} · ${readOnly ? 'View Only' : 'Guest Editor'}` : isCloud ? workbookName || 'Business Edition' : 'ကိုယ်ပိုင်စာရင်း'}</small></div>
        <span className="status" role="status">{status}</span>
        {ready && !isShared && (
          <button
            type="button"
            className="office-save-button"
            disabled={saving}
            onClick={() => fileInput.current?.click()}
          >
            <FileActionIcon path="M3 19V5h7l2 3h9v3 M3 19l4-8h15l-4 8z" />
            {isCloud ? 'Import File' : 'Open File'}
          </button>
        )}
        {isRemote && !readOnly && (
          <button
            type="button"
            className="office-save-button"
            disabled={!ready || saving}
            onClick={() => void saveToDatabase()}
          >
            <FileActionIcon path="M4 3h13l3 3v15H4z M8 3v6h8V3 M8 21v-8h8v8" />
            {saving ? 'သိမ်းနေသည်...' : 'Save'}
          </button>
        )}
      </header>
      {ready && <>
        {!readOnly && <section ref={toolbar} className="toolbar" aria-label="စာရွက် ကိရိယာများ">
          <input ref={fileInput} type="file" accept=".binhlaigsheet,.xlsx,.csv" hidden
            onChange={(event) => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (file) void openWorkbook(file)
            }} />
          {!isShared && <ToolMenu label="ဖိုင်">
            <Button type="button" variant="outline" disabled={saving} onClick={() => {
              if (isCloud) void saveToDatabase()
              else downloadWorkbook()
            }}><FileActionIcon path="M4 3h13l3 3v15H4z M8 3v6h8V3 M8 21v-8h8v8" />{saving ? 'သိမ်းနေသည်...' : 'ဖိုင်အဖြစ် သိမ်းရန်'}</Button>
            {isCloud && <>
              <Button type="button" variant="outline" disabled={saving} onClick={() => void saveToDatabase(true)}>Save As</Button>
              <Button type="button" variant="outline" onClick={downloadWorkbook}>Download File</Button>
            </>}
            <Button type="button" variant="outline" onClick={() => void downloadExcel()}><FileActionIcon path="M5 3h10l4 4v14H5z M14 3v5h5 M8 11h8v7H8z M8 14.5h8 M12 11v7" />Excel (.xlsx) ထုတ်ရန်</Button>
            <Button type="button" variant="outline" onClick={() => {
              closeToolMenu()
              window.print()
            }}><FileActionIcon path="M7 8V3h10v5 M7 17H4V8h16v9h-3 M7 14h10v7H7z M16 11h1" />လက်ရှိစာရွက် ပုံနှိပ်ရန်</Button>
            <Button type="button" variant="outline" onClick={() => {
              closeToolMenu()
              fileInput.current?.click()
            }}><FileActionIcon path="M3 19V5h7l2 3h9v3 M3 19l4-8h15l-4 8z" />ဖိုင်ဖွင့်ရန်</Button>
              <Button type="button" variant="outline" onClick={() => {
                closeToolMenu()
                const name = window.prompt('စာရွက် အမည်', sheet.name)?.trim()
                if (name) save(sheets.map((item, index) => index === active ? { ...item, name } : item))
              }}><FileActionIcon path="M4 20h4L20 8l-4-4L4 16z M14 6l4 4" />စာရွက် အမည်ပြောင်းရန်</Button>
          </ToolMenu>}
          <ToolMenu label="ဆဲလ်">
            <Button type="button" variant="outline" onClick={() => {
              closeToolMenu()
              setSizeDialogOpen(true)
            }}>အကျယ် / အမြင့် ပြောင်းရန်</Button>
              <Button type="button" variant="outline" onClick={() => {
                closeToolMenu()
                focusCellEditor()
              }}>ဆဲလ် ပြင်ရန်</Button>
              <Button type="button" variant="outline" onClick={() => {
                closeToolMenu()
                if (selectedAddresses.length === 1 || window.confirm('ရွေးထားသော ဆဲလ်များ၏ တန်ဖိုးကို ရှင်းမလား။')) editRange('')
              }}>ဆဲလ် အချက်အလက် ရှင်းရန်</Button>
          </ToolMenu>
          <SheetLayoutTools
            selectedCount={rawSelection.length}
            selectedRange={range ? range.start + ':' + range.end : cell}
            isMerged={selectionMerged}
            isWrapped={selectionWrapped}
            isTextArea={selectionTextArea}
            readOnly={readOnly || !!formulaDraft}
            onMerge={applyLayoutMerge}
            onUnmerge={applyLayoutUnmerge}
            onWrapText={applyLayoutWrap}
            onTextArea={applyLayoutTextArea}
            onAutoRowHeight={() => {
              if (readOnly || formulaDraft) return
              const wraps = toggleCellLayout(sheet.wraps, selectedAddresses, true)
              saveActive(fitTextRows({ ...sheet, wraps }, selectedAddresses))
            }}
          />
              <label className="currency-tool">
                <span>ဆဲလ်ပုံစံ <small lang="en">Cell format</small></span>
                <select value={sheet.currencies?.[cell] ?? ''} onChange={(event) => {
                  const value = event.target.value
                  if (value === '' || Object.hasOwn(numberFormats, value) || Object.hasOwn(dateFormats, value)) setCellFormat(value as CellFormat | '')
                }}>
                  <option value="">ပုံမှန်</option>
                  <option value="date">ရက်စွဲ (Date)</option>
                  <option value="time">အချိန် (Time)</option>
                  <option value="datetime">ရက်စွဲနှင့် အချိန် (Date &amp; Time)</option>
                  <option value="percent">ရာခိုင်နှုန်း (%)</option>
                  <option value="MMK">မြန်မာကျပ် (MMK)</option>
                  <option value="USD">အမေရိကန်ဒေါ်လာ (USD)</option>
                  <option value="THB">ထိုင်းဘတ် (THB)</option>
                  <option value="JPY">ဂျပန်ယန်း (JPY)</option>
                </select>
              </label>
          <ToolMenu label="စာလုံး">
              <div className="font-tools text-style-tools" role="group" aria-label="စာလုံးပုံစံ">
                <select aria-label="စာလုံးအရွယ်" value={selectedFont?.size ?? 14}
                  onChange={(event) => setCellFont({ size: Number(event.target.value) })}>
                  {fontSizes.map((size) => <option key={size} value={size}>{size} px</option>)}
                </select>
                {fontToggles.map(({ key, icon, label }) => <Button key={key} type="button" variant="outline"
                  data-font={key} aria-label={label} title={label} aria-pressed={!!selectedFont?.[key]}
                  onClick={() => setCellFont({ [key]: !selectedFont?.[key] })}>{icon}</Button>)}
                <input type="color" aria-label="စာလုံးအရောင်" title="စာလုံးအရောင်"
                  value={selectedFont?.color ?? '#0f172a'} onChange={(event) => setCellFont({ color: event.target.value })} />
              </div>
          </ToolMenu>
          <ToolMenu label="အရောင်">
              <div className="font-tools" role="group" aria-label="ဆဲလ် နောက်ခံအရောင်">
                <label className="cell-fill-label">
                  ဆဲလ် နောက်ခံအရောင်
                  <input type="color" value={sheet.fills?.[cell] ?? '#ffffff'}
                    onChange={(event) => setCellFill(event.target.value)} />
                </label>
                <Button type="button" variant="outline" disabled={!selectedAddresses.some((address) => sheet.fills?.[address])}
                  onClick={() => setCellFill(null)}>နောက်ခံအရောင် ဖယ်ရန်</Button>
              </div>
          </ToolMenu>
          <ToolMenu label="စာသားညှိ">
              <div className="font-tools alignment-tools" role="group" aria-label="စာသား အလျားလိုက်ညှိရန်">
                {alignments.map(({ value, label, icon }) => <Button key={value} type="button" variant="outline"
                  aria-label={label} title={label} aria-pressed={(sheet.alignments?.[cell] ?? 'left') === value}
                  onClick={() => save(sheets.map((item, index) => index === active
                    ? { ...item, alignments: { ...item.alignments, ...Object.fromEntries(selectedAddresses.map((address) => [address, value])) } } : item))}>
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none"
                    stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d={icon} /></svg>
                </Button>)}
              </div>
              <label className="currency-tool">
                စာသားလှည့်ရန်
                <select value={sheet.rotations?.[cell] ?? 0} onChange={(event) => {
                  const angle = Number(event.target.value)
                  save(sheets.map((item, index) => index === active
                    ? { ...item, rotations: { ...item.rotations, ...Object.fromEntries(selectedAddresses.map((address) => [address, angle])) } }
                    : item))
                }}>
                  <option value={0}>ပုံမှန် (0°)</option>
                  <option value={-45}>ဘယ်လှည့် (−45°)</option>
                  <option value={45}>ညာလှည့် (45°)</option>
                  <option value={-90}>ဘယ်လှည့် (−90°)</option>
                  <option value={90}>ညာလှည့် (90°)</option>
                </select>
              </label>
          </ToolMenu>
          <ToolMenu label="တွက်ချက်မှု">
              <div className="font-tools" role="group" aria-label="ဆဲလ် တွက်ချက်ရန်">
                {operators.map(({ value, label, icon }) => <Button key={value} type="button" variant="outline"
                  aria-label={label} title={label} aria-pressed={formulaDraft?.operator === value}
                  onClick={() => {
                    closeToolMenu()
                    setRange(null)
                    setFormulaDraft({ target: formulaDraft?.target ?? cell, operator: value, operands: [] })
                  }}>
                  {icon}
                </Button>)}
              </div>
          </ToolMenu>
          {formulaDraft && !formulaDraft.reviewing && <div className="font-tools">
            <span role="status">{formulaDraft.target} အတွက် ဆဲလ် {formulaDraft.operands.length} ခု ရွေးထားသည်</span>
            <Button type="button" variant="outline" disabled={formulaDraft.operands.length < (isAggregate(formulaDraft.operator) ? 1 : 2)}
              onClick={() => setFormulaDraft({ ...formulaDraft, reviewing: true })}>တွက်ချက်ပုံ ကြည့်ရန်</Button>
            <Button type="button" variant="outline" onClick={() => setFormulaDraft(null)}>မလုပ်တော့ပါ</Button>
          </div>}
          {range && <div className="font-tools" role="group" aria-label="ရွေးထားသော ဆဲလ်များ">
            <span role="status">{range.start}:{range.end} · {selectedAddresses.length} ဆဲလ်</span>
            <Button type="button" variant="outline" disabled={selectedAddresses.length < 2} onClick={() => {
              const value = window.prompt('ရွေးထားသော ဆဲလ်အားလုံးတွင် ထည့်မည့်တန်ဖိုး', raw)
              if (value !== null) editRange(value)
            }}>တန်ဖိုးတူ ထည့်ရန်</Button>
            <Button type="button" variant="outline" disabled={selectedAddresses.length < 3 ||
              (range.start[0] !== range.end[0] && range.start.slice(1) !== range.end.slice(1))}
              onClick={fillSeries}>အစဉ်လိုက် ဖြည့်ရန်</Button>
            <Button type="button" variant="outline" onClick={() => setRange(null)}>ရွေးချယ်မှု ပိတ်ရန်</Button>
          </div>}
        </section>}
        <div className="formula">
          <span>{cell}</span><b aria-hidden="true">ƒx</b>
          {multiline ? <textarea ref={node => { editor.current = node }} rows={3}
            aria-label="စာပိုဒ် ရေးရန်" value={raw} readOnly={readOnly}
            placeholder="အကြောင်းအရာ ရေးပါ…"
            onChange={event => update({ [cell]: event.target.value })}
            onKeyDown={event => {
              if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
                event.preventDefault()
                document.getElementById(cell)?.focus()
              }
            }} /> : <input ref={node => { editor.current = node }} aria-label="ဆဲလ်တန်ဖိုး သို့မဟုတ် တွက်ချက်ပုံ" value={raw} readOnly={readOnly}
            placeholder="တန်ဖိုး သို့မဟုတ် =SUM(A1:A10) ထည့်ပါ"
            onChange={(event) => update({ [cell]: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.preventDefault()
                move(columns.indexOf(cell[0]), Number(cell.slice(1)) + 1)
              }
            }} />}
        </div>
        <div className="grid">
          <table aria-label={sheet.name} style={{ width: 42 + columns.reduce((total, column) => total + width(column), 0) }}>
            <colgroup><col style={{ width: 42 }} />{columns.map((column) => <col key={column} style={{ width: width(column) }} />)}</colgroup>
            <thead><tr><th aria-label="အတန်း နံပါတ်များ" />{columns.map((column) => <th scope="col" key={column}>{column}{resizeHandle('widths', column, width(column))}</th>)}</tr></thead>
            <tbody>{rows.map((row) => <tr key={row}>
              <th scope="row" style={{ height: height(row) }}>{row}{resizeHandle('heights', String(row), height(row))}</th>
              {columns.map((column, index) => {
                const address = column + row
                const span = getCellSpan(sheet.merges, address)
                if (span.hidden) return null
                const cellHeight = Array.from({ length: span.rowSpan }, (_, offset) => height(row + offset)).reduce((total, value) => total + value, 0) - 1
                const wrapped = !!sheet.wraps?.[address] || !!sheet.textAreas?.[address] || !!sheet.cells[address]?.includes('\n')
                const inlineEditing = !readOnly && !formulaDraft && cell === address && editingArea?.sheet === active && editingArea.address === address
                const formatted = formatCell(display(sheet.cells, address), sheet.currencies?.[address])
                const font = sheet.fonts?.[address]
                return <td key={address} colSpan={span.colSpan} rowSpan={span.rowSpan} data-cell-address={address} className={cell === address && pickerType ? "has-picker" : undefined}><button style={{
                  height: cellHeight,
                  whiteSpace: wrapped ? 'pre-wrap' : undefined,
                  overflowWrap: wrapped ? 'anywhere' : undefined,
                  textOverflow: wrapped ? 'clip' : undefined,
                  alignContent: wrapped ? 'start' : undefined,
                  lineHeight: wrapped ? 1.6 : undefined,
                  paddingBlock: wrapped ? 6 : undefined,
                  fontFamily: font?.family ? fontFamilies[font.family] : undefined,
                  fontSize: font?.size,
                  color: font?.color,
                  backgroundColor: sheet.fills?.[address],
                  textAlign: sheet.alignments?.[address],
                  fontWeight: font?.bold ? 700 : undefined,
                  fontStyle: font?.italic ? 'italic' : undefined,
                  textDecoration: [font?.underline && 'underline', font?.strike && 'line-through'].filter(Boolean).join(' ') || undefined,
                }} id={address} className={cell === address ? 'selected' : ''}
                  tabIndex={cell === address ? 0 : -1} aria-pressed={selectedSet.has(address)}
                  data-range={range && selectedSet.has(address) ? true : undefined}
                  aria-label={address + ': ' + formatted}
                  onFocus={() => { if (!formulaDraft && !range) setCell(address) }}
                  data-operand={formulaDraft?.operands.includes(address) || undefined}
                  onClick={() => {
                    if (!formulaDraft) {
                      setRange(null)
                      setCell(address)
                    } else if (address !== formulaDraft.target) {
                      setFormulaDraft({ ...formulaDraft, operands: formulaDraft.operands.includes(address)
                        ? formulaDraft.operands.filter((operand) => operand !== address)
                        : [...formulaDraft.operands, address] })
                    }
                  }}
                  onDoubleClick={() => { if (!formulaDraft && !range) focusCellEditor(address) }}
                  onCopy={(event) => { event.clipboardData.setData('text/plain', sheet.cells[address] ?? ''); event.preventDefault() }}
                  onPaste={(event) => {
                    event.preventDefault()
                    if (readOnly) return
                    const changes: Cells = {}
                    event.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n').slice(0, 101 - row)
                      .forEach((line, offset) => line.split('\t').slice(0, 26 - index)
                        .forEach((value, width) => { changes[columns[index + width] + (row + offset)] = value }))
                    update(changes)
                  }}
                  onKeyDown={(event) => {
                    if (event.ctrlKey || event.metaKey || event.altKey || event.nativeEvent.isComposing) return
                    const moves: Record<string, [number, number]> = {
                      ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1],
                      ArrowDown: [0, 1], Enter: [0, event.shiftKey ? -1 : 1],
                    }
                    const delta = moves[event.key]
                    if (Array.isArray(delta)) {
                      event.preventDefault()
                      move(index + delta[0], row + delta[1])
                    } else if (readOnly) {
                       return
                    } else if (event.key === 'Delete' || event.key === 'Backspace') {
                      event.preventDefault()
                      update({ [address]: '' })
                    } else if (event.key === 'F2' || event.key.length === 1 && event.key !== ' ') {
                      event.preventDefault()
                      if (event.key !== 'F2') update({ [address]: event.key })
                      if (sheet.textAreas?.[address]) setEditingArea({ sheet: active, address })
                      else editor.current?.focus()
                    }
                  }}>{sheet.rotations?.[address] ? <span style={{ display: 'inline-block', transform: `rotate(${sheet.rotations[address]}deg)` }}>{formatted}</span> : formatted}</button>
                  {inlineEditing && <textarea
                    autoFocus
                    className="inline-cell-textarea"
                    aria-label={address + ' · Text Area'}
                    value={sheet.cells[address] ?? ''}
                    style={{ fontFamily: font?.family ? fontFamilies[font.family] : undefined, fontSize: font?.size, color: font?.color,
                      backgroundColor: sheet.fills?.[address], fontWeight: font?.bold ? 700 : undefined,
                      fontStyle: font?.italic ? 'italic' : undefined, textAlign: sheet.alignments?.[address] }}
                    onChange={event => update({ [address]: event.target.value })}
                    onBlur={() => setEditingArea(null)}
                    onKeyDown={event => {
                      if (event.nativeEvent.isComposing) return
                      if (event.key === 'Escape' || (event.key === 'Enter' && (event.ctrlKey || event.metaKey))) {
                        event.preventDefault()
                        setEditingArea(null)
                        document.getElementById(address)?.focus()
                      }
                    }} />}
                  {!readOnly && !inlineEditing && cell === address && pickerType && <Button type="button" variant="outline"
                    className="cell-picker" aria-haspopup="dialog"
                    aria-label={pickerType === 'time' ? 'အချိန် ရွေးရန်' : 'ရက်စွဲ ရွေးရန်'}
                    onClick={openDatePicker}>
                    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none"
                      stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                      {pickerType === 'time'
                        ? <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>
                        : <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2" /></>}
                    </svg>
                  </Button>}
                  {!readOnly && !inlineEditing && cell === address && !formulaDraft && <span className="range-handle"
                    aria-hidden="true"
                    onPointerDown={(event) => {
                      if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return
                      event.preventDefault()
                      event.currentTarget.setPointerCapture(event.pointerId)
                    }}
                    onPointerMove={(event) => {
                      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
                      const target = document.elementFromPoint(event.clientX, event.clientY)
                        ?.closest<HTMLElement>('[data-cell-address]')
                      const end = target?.dataset.cellAddress
                      if (end && target?.closest('.binhlaig-workbook') === event.currentTarget.closest('.binhlaig-workbook')) {
                        const targetMerge = findMergedCell(sheet.merges, end)
                        setRange(end === address ? null : { start: address, end: targetMerge?.end ?? end })
                      }
                    }} />}
                </td>
              })}
            </tr>)}</tbody>
          </table>
        </div>
        <PrintSheet sheet={sheet} />
        <Dialog open={sizeDialogOpen} onOpenChange={setSizeDialogOpen}>
          {sizeDialogOpen && <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>{cell} · အကျယ် / အမြင့် ပြောင်းရန်</DialogTitle>
              <DialogDescription>ရွေးထားသော ဆဲလ်၏ ကော်လံနှင့် အတန်း အရွယ်အစားကို pixel ဖြင့် သတ်မှတ်ပါ။</DialogDescription>
            </DialogHeader>
            <form className="grid gap-4" onSubmit={(event) => {
              event.preventDefault()
              const fields = new FormData(event.currentTarget)
              const columnWidth = Number(fields.get('columnWidth'))
              const rowHeight = Number(fields.get('rowHeight'))
              if (!Number.isInteger(columnWidth) || columnWidth < columnLimits.min || columnWidth > columnLimits.max ||
                  !Number.isInteger(rowHeight) || rowHeight < rowLimits.min || rowHeight > rowLimits.max) return
              save(sheets.map((item, index) => index === active ? {
                ...item,
                widths: { ...item.widths, [cell[0]]: columnWidth },
                heights: { ...item.heights, [cell.slice(1)]: rowHeight },
              } : item))
              setSizeDialogOpen(false)
            }}>
              <label className="grid gap-1">
                ကော်လံ {cell[0]} အကျယ်
                <input name="columnWidth" type="number" inputMode="numeric" required {...columnLimits}
                  defaultValue={Math.round(width(cell[0]))} className="rounded-md border p-2" />
              </label>
              <label className="grid gap-1">
                အတန်း {cell.slice(1)} အမြင့်
                <input name="rowHeight" type="number" inputMode="numeric" required {...rowLimits}
                  defaultValue={Math.round(height(Number(cell.slice(1))))} className="rounded-md border p-2" />
              </label>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setSizeDialogOpen(false)}>မလုပ်တော့ပါ</Button>
                <Button type="submit" variant="outline">သိမ်းရန်</Button>
              </div>
            </form>
          </DialogContent>}
        </Dialog>
        {formulaDraft?.reviewing &&
          <Dialog open onOpenChange={(open) => { if (!open) setFormulaDraft({ ...formulaDraft, reviewing: false }) }}>
            <DialogContent className="sm:max-w-sm">
              <DialogHeader>
                <DialogTitle>တွက်ချက်ပုံ ထည့်ရန်</DialogTitle>
                <DialogDescription>အတည်ပြုပြီးလျှင် {formulaDraft.target} ဆဲလ်တွင် သိမ်းပါမည်။</DialogDescription>
              </DialogHeader>
              <p className="max-h-40 overflow-auto break-all rounded-md border p-3 font-mono">
                {formulaDraft.target} ← {draftFormula(formulaDraft)}
              </p>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setFormulaDraft({ ...formulaDraft, reviewing: false })}>ဆက်ရွေးရန်</Button>
                <Button type="button" variant="outline" onClick={() => {
                  update({ [formulaDraft.target]: draftFormula(formulaDraft) })
                  setCell(formulaDraft.target)
                  setFormulaDraft(null)
                }}>တွက်ချက်ပုံ ထည့်ရန်</Button>
              </div>
            </DialogContent>
          </Dialog>}
        <footer aria-label="စာရွက်များ">
          {!isShared && <Button type="button" variant="outline" aria-label="စာရွက် ထည့်ရန်" onClick={() => {
            save([...sheets, { name: 'စာရွက် ' + (sheets.length + 1), cells: {} }])
            setFormulaDraft(null)
            setRange(null)
            setActive(sheets.length)
            setCell('A1')
          }}>＋</Button>}
          {sheets.map((item, index) => <div className="sheet-tab" key={index} data-active={active === index}>
            <Button type="button" variant="outline" aria-pressed={active === index}
              onClick={() => { setEditingArea(null); setFormulaDraft(null); setRange(null); setActive(index); setCell('A1') }}>{item.name}</Button>
            {!isShared && <Button type="button" variant="outline" className="delete-sheet" disabled={sheets.length === 1}
              aria-label={item.name + ' ဖျက်ရန်'} aria-haspopup="dialog" title={item.name + ' ဖျက်ရန်'}
              onClick={() => {
                setFormulaDraft(null)
                setDeleteIndex(index)
                deleteDialog.current?.showModal()
              }}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5" />
              </svg>
            </Button>}
          </div>)}
        </footer>
        {pickerType && <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
          <DialogContent className="sm:max-w-sm max-h-[90dvh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{cell} · {pickerType === 'date' ? 'ရက်စွဲ ရွေးရန်'
                : pickerType === 'time' ? 'အချိန် ရွေးရန်' : 'ရက်စွဲနှင့် အချိန် ရွေးရန်'}</DialogTitle>
              <DialogDescription>ရွေးပြီးလျှင် သိမ်းရန် နှိပ်ပါ။</DialogDescription>
            </DialogHeader>
            {pickerType !== 'time' && pickerMonth && <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <Button type="button" variant="outline" onClick={() => shiftPickerMonth(-1)}>အရင်လ</Button>
                <span aria-live="polite">{pickerMonth.toLocaleDateString('my-MM', { month: 'long', year: 'numeric' })}</span>
                <Button type="button" variant="outline" onClick={() => shiftPickerMonth(1)}>နောက်လ</Button>
              </div>
              <Calendar key={calendarDay(pickerMonth).slice(0, 7)} mode="single" selected={pickerDate}
                month={pickerMonth} defaultMonth={pickerMonth} hideNavigation
                onSelect={setPickerDate} className="mx-auto" />
            </div>}
            <form className="grid gap-4" onSubmit={(event) => {
              event.preventDefault()
              if (pickerType !== 'time' && !pickerDate) return
              if (pickerType !== 'date' && !pickerTime) return
              const day = pickerDate ? calendarDay(pickerDate) : ''
              const value = pickerType === 'time' ? pickerTime
                : pickerType === 'date' ? day : day + 'T' + pickerTime
              update({ [cell]: value })
              setPickerOpen(false)
            }}>
              {pickerType !== 'date' && <label className="grid gap-1">
                အချိန်
                <input type="time" required step={1} value={pickerTime}
                  onChange={(event) => setPickerTime(event.target.value)} className="rounded-md border p-2" />
              </label>}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setPickerOpen(false)}>မလုပ်တော့ပါ</Button>
                <Button type="submit" variant="outline" disabled={
                  (pickerType !== 'time' && !pickerDate) || (pickerType !== 'date' && !pickerTime)
                }>သိမ်းရန်</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>}
        <dialog ref={deleteDialog} className="delete-dialog" aria-labelledby="delete-sheet-title"
          aria-describedby="delete-sheet-description" onClose={() => setDeleteIndex(null)}>
          <h2 id="delete-sheet-title">စာရွက်ကို ဖျက်မလား</h2>
          <p id="delete-sheet-description"><strong>{deleteIndex === null ? '' : sheets[deleteIndex]?.name}</strong> နှင့် အထဲက အချက်အလက်အားလုံးကို ဖျက်မှာလား။</p>
          <div className="dialog-actions">
            <Button type="button" variant="outline" autoFocus onClick={() => deleteDialog.current?.close()}>မလုပ်တော့ပါ</Button>
            <Button type="button" variant="outline" className="confirm-delete" onClick={() => {
              if (isShared || deleteIndex === null || sheets.length === 1) return
              const remaining = sheets.filter((_, index) => index !== deleteIndex)
              save(remaining)
              setRange(null)
              if (deleteIndex === active) {
                setActive(Math.min(active, remaining.length - 1))
                setCell('A1')
              } else if (deleteIndex < active) {
                setActive(active - 1)
              }
              deleteDialog.current?.close()
            }}>စာရွက် ဖျက်ရန်</Button>
          </div>
        </dialog>
      </>}
    </main>
  )

}

function FileActionIcon({ path }: { path: string }) {
  return <svg aria-hidden="true" className="file-action-icon" width="16" height="16"
    viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
    strokeLinecap="round" strokeLinejoin="round">
    <path d={path} />
  </svg>
}

function ToolMenu({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details name="binhlaig-sheet-tools" className="file-menu"
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !event.currentTarget.open) return
        event.currentTarget.open = false
        event.currentTarget.querySelector('summary')?.focus()
      }}>
      <summary>{label} <span aria-hidden="true">▾</span></summary>
      <div className="file-panel">{children}</div>
    </details>
  )
}

function PrintSheet({ sheet }: { sheet: Sheet }) {
  let lastRow = 1
  let lastColumn = 0
  for (const address of Object.keys(sheet.cells)) {
    if (!sheet.cells[address] || !cellAddress.test(address)) continue
    lastRow = Math.max(lastRow, Number(address.slice(1)))
    lastColumn = Math.max(lastColumn, columns.indexOf(address[0]))
  }

  for (const merge of Object.values(sheet.merges ?? {})) {
    const bounds = normalizeRange(merge.start, merge.end)
    lastRow = Math.max(lastRow, bounds.bottom)
    lastColumn = Math.max(lastColumn, bounds.right)
  }
  const hasMerges = Object.keys(sheet.merges ?? {}).length > 0

  // A4 portrait minus two 12 mm margins and the table's left border.
  const printableWidth = Math.floor((210 - 24) * 96 / 25.4) - 1
  const columnGroups: { columns: { name: string; width: number }[]; width: number }[] = []
  let group = { columns: [] as { name: string; width: number }[], width: 0 }
  for (const name of columns.slice(0, lastColumn + 1)) {
    const width = sheet.widths?.[name] ?? defaultColumnWidth
    if (!hasMerges && group.columns.length && group.width + width > printableWidth) {
      columnGroups.push(group)
      group = { columns: [], width: 0 }
    }
    group.columns.push({ name, width })
    group.width += width
  }
  columnGroups.push(group)

  return <article className="print-sheet">
    {columnGroups.map(({ columns: printColumns, width }) => <section className="print-column-group" key={printColumns[0].name}>
    <h2>{sheet.name}</h2>
    <table aria-label={sheet.name} style={{ width: width + 1, zoom: hasMerges ? Math.min(1, printableWidth / (width + 1)) : 1 }}> 
      <colgroup>{printColumns.map(({ name, width }) => <col key={name} style={{ width }} />)}</colgroup>
      <tbody>{rows.slice(0, lastRow).map((row) => <tr key={row}>
        {printColumns.map(({ name: column }) => {
          const address = column + row
          const span = getCellSpan(sheet.merges, address)
          if (span.hidden) return null
          const wrapped = !!sheet.wraps?.[address] || !!sheet.textAreas?.[address] || !!sheet.cells[address]?.includes('\n')
          const cellHeight = Array.from({ length: span.rowSpan }, (_, offset) => sheet.heights?.[String(row + offset)] ?? defaultRowHeight).reduce((sum, value) => sum + value, 0) - 1
          const font = sheet.fonts?.[address]
          return <td key={address} colSpan={span.colSpan} rowSpan={span.rowSpan} style={{
            backgroundColor: sheet.fills?.[address],
            textAlign: sheet.alignments?.[address],
            color: font?.color,
            fontFamily: font?.family ? fontFamilies[font.family] : undefined,
            fontSize: font?.size,
            fontWeight: font?.bold ? 700 : undefined,
            fontStyle: font?.italic ? 'italic' : undefined,
            textDecoration: [font?.underline && 'underline', font?.strike && 'line-through'].filter(Boolean).join(' ') || undefined,
          }}><div className="print-cell" style={wrapped ? { minHeight: cellHeight, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', overflow: 'visible', lineHeight: 1.6, paddingBlock: 6 } : { height: cellHeight }}>
            <span style={sheet.rotations?.[address] ? { display: 'inline-block', transform: `rotate(${sheet.rotations[address]}deg)` } : undefined}>
              {formatCell(display(sheet.cells, address), sheet.currencies?.[address])}
            </span>
          </div></td>
        })}
      </tr>)}</tbody>
    </table>
    </section>)}
  </article>
}

const workbookCss = `
.binhlaig-workbook .print-sheet { display: none; }
@media print {
  @page { size: A4 portrait; margin: 12mm; }
  body { margin: 0; }
  .binhlaig-workbook .print-column-group + .print-column-group { break-before: page; }
  .binhlaig-workbook { display: block !important; height: auto !important; }
  .binhlaig-workbook > :not(.print-sheet) { display: none !important; }
  .binhlaig-workbook .print-sheet { display: block; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  .binhlaig-workbook .print-column-group h2 { margin: 0 0 10px; text-align: center; }
  .binhlaig-workbook .print-sheet table { margin-inline: auto; table-layout: fixed; border-spacing: 0; border-collapse: separate; border-top: 1px solid #b8c2ce; border-left: 1px solid #b8c2ce; }
  .binhlaig-workbook .print-sheet tr { break-inside: avoid; }
  .binhlaig-workbook .print-sheet td { padding: 0; border-right: 1px solid #b8c2ce; border-bottom: 1px solid #b8c2ce; }
  .binhlaig-workbook .print-cell { padding-inline: 7px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; align-content: center; }
}

.binhlaig-workbook * { box-sizing: border-box; }

.binhlaig-workbook { height: 100dvh; display: flex; flex-direction: column; }

.binhlaig-workbook header, .binhlaig-workbook .toolbar, .binhlaig-workbook .formula, .binhlaig-workbook footer { display: flex; align-items: center; gap: 10px; padding: 8px 14px; }

.binhlaig-workbook header { background: #0f172a; color: white; min-height: 65px; }

.binhlaig-workbook h1 { margin: 0; font-size: 18px; }

.binhlaig-workbook small { color: #dbe5f4; }

.binhlaig-workbook .brand { display: grid; place-items: center; background: #fff; color: #0f172a; width: 36px; height: 36px; border-radius: 9px; font-size: 21px; font-weight: 800; }

.binhlaig-workbook .status { margin-left: auto; text-align: right; font-size: 12px; }
.binhlaig-workbook header { flex-wrap: wrap; flex-shrink: 0; }
.binhlaig-workbook .office-save-button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; flex-shrink: 0; min-height: 44px; padding: 9px 18px; border: 1px solid #047857; border-radius: 8px; background: #047857; color: white; font-weight: 600; white-space: nowrap; cursor: pointer; }
.binhlaig-workbook .office-save-button:hover:not(:disabled) { background: #065f46; }
.binhlaig-workbook .office-save-button:disabled { opacity: .6; cursor: not-allowed; }
.binhlaig-workbook .office-save-button:focus-visible { outline: 2px solid white; outline-offset: 2px; }
@media print { .binhlaig-workbook .office-save-button { display: none !important; } }


.binhlaig-workbook .toolbar, .binhlaig-workbook footer { background: #f0f4fa; overflow-x: auto; flex-shrink: 0; }

.binhlaig-workbook .toolbar button, .binhlaig-workbook footer button { background: white; border: 1px solid #cbd5e1; padding: 7px 11px; border-radius: 6px; white-space: nowrap; }

.binhlaig-workbook footer button[aria-pressed=true] { background: #e0e9f7; border-color: #8299bb; font-weight: 700; }

.binhlaig-workbook .formula { border-block: 1px solid #d5deeb; }

.binhlaig-workbook .formula span { min-width: 45px; text-align: center; }

.binhlaig-workbook .formula textarea { width: 100%; min-width: 0; resize: vertical; min-height: 84px; max-height: 35dvh; border: 1px solid #cbd5e1; border-radius: 5px; padding: 8px; line-height: 1.6; font: inherit; }
.binhlaig-workbook td .inline-cell-textarea { position: absolute; inset: 0; z-index: 2; box-sizing: border-box; width: 100%; height: 100%; resize: none; padding: 6px 7px; border: 2px solid #107c41; border-radius: 0; background: white; color: #0f172a; line-height: 1.6; font: inherit; white-space: pre-wrap; overflow-wrap: anywhere; outline: none; }
@media (any-pointer: coarse) { .binhlaig-workbook .formula textarea, .binhlaig-workbook td .inline-cell-textarea { font-size: 16px; } }
.binhlaig-workbook .formula input { width: 100%; min-width: 0; border: 1px solid #cbd5e1; padding: 7px; border-radius: 5px; }

.binhlaig-workbook .grid { flex: 1; min-height: 0; overflow: auto; }

.binhlaig-workbook table { border-spacing: 0; table-layout: fixed; width: max-content; }

.binhlaig-workbook th, .binhlaig-workbook td { border-right: 1px solid #dce4ef; border-bottom: 1px solid #dce4ef; padding: 0; }

.binhlaig-workbook th { background: #f1f5fa; font-weight: 500; min-width: 42px; height: 28px; }

.binhlaig-workbook thead th { position: sticky; top: 0; z-index: 2; }

.binhlaig-workbook tbody th, .binhlaig-workbook thead th:first-child { position: sticky; left: 0; z-index: 1; }

.binhlaig-workbook thead th:first-child { z-index: 3; }

.binhlaig-workbook td button { display: block; border: 0; width: 100%; padding: 0 7px; background: white; text-align: left; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.binhlaig-workbook .cell-fill-label { display: flex; align-items: center; gap: 6px; }
.binhlaig-workbook .font-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }

.binhlaig-workbook .font-tools select, .binhlaig-workbook .font-tools input { font: inherit; color: inherit; background: white; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px; }

.binhlaig-workbook .font-tools input { width: 36px; height: 34px; }

.binhlaig-workbook .font-tools button[aria-pressed=true] { background: #e0e9f7; border-color: #8299bb; }

.binhlaig-workbook .alignment-tools button { display: grid; place-items: center; }
.binhlaig-workbook .font-tools [data-font=bold] { font-weight: 700; }

.binhlaig-workbook .font-tools [data-font=italic] { font-style: italic; }

@media (any-pointer: coarse) {
  .binhlaig-workbook .text-style-tools { gap: 8px; }
  .binhlaig-workbook .text-style-tools button[data-font] {
    display: inline-grid; place-items: center; min-width: 44px; min-height: 44px;
    height: auto; padding: 8px; touch-action: manipulation;
  }
  .binhlaig-workbook .text-style-tools select,
  .binhlaig-workbook .text-style-tools input { min-height: 44px; font-size: 16px; }
  .binhlaig-workbook .text-style-tools input[type=color] { min-width: 44px; }
}
.binhlaig-workbook .font-tools [data-font=strike] { text-decoration: line-through; }
.binhlaig-workbook .font-tools [data-font=underline] { text-decoration: underline; }

.binhlaig-workbook .toolbar { flex-wrap: wrap; position: relative; z-index: 4; overflow: visible; }

.binhlaig-workbook .currency-tool { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }

.binhlaig-workbook .currency-tool small { color: #475569; }

.binhlaig-workbook .currency-tool select { font: inherit; color: inherit; background: white; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px; max-width: 100%; }



.binhlaig-workbook .file-menu summary { list-style: none; display: flex; gap: 12px; align-items: center; cursor: pointer; background: #0f172a; color: white; padding: 8px 14px; border-radius: 6px; }

.binhlaig-workbook .file-menu summary::-webkit-details-marker { display: none; }

.binhlaig-workbook .file-panel { position: absolute; top: 100%; left: 14px; width: min(320px, calc(100vw - 28px)); max-height: min(65dvh, 480px); overflow-y: auto; overscroll-behavior: contain; display: grid; gap: 6px; padding: 10px; border: 1px solid #cbd5e1; border-radius: 8px; background: white; box-shadow: 0 8px 24px #0f172a26; }


.binhlaig-workbook .file-panel button { display: flex; align-items: center; justify-content: flex-start; gap: 8px; }
.binhlaig-workbook .file-action-icon { flex-shrink: 0; }

.binhlaig-workbook .sheet-tab { display: flex; flex: 0 0 auto; border: 1px solid #cbd5e1; border-radius: 6px; background: white; overflow: hidden; }

.binhlaig-workbook .sheet-tab[data-active=true] { background: #e0e9f7; border-color: #8299bb; }

.binhlaig-workbook .sheet-tab button { border: 0; border-radius: 0; background: transparent; }

.binhlaig-workbook .sheet-tab .delete-sheet { display: grid; place-items: center; padding: 7px; }

.binhlaig-workbook .delete-sheet:not(:disabled):hover { color: #b91c1c; background: #fef2f2; }

.binhlaig-workbook .delete-dialog { width: min(420px, calc(100% - 32px)); padding: 22px; color: #0f172a; background: white; border: 1px solid #cbd5e1; border-radius: 12px; }

.binhlaig-workbook .delete-dialog::backdrop { background: #0f172a80; }

.binhlaig-workbook .delete-dialog h2 { margin: 0; font-size: 18px; }

.binhlaig-workbook .delete-dialog p { overflow-wrap: anywhere; }

.binhlaig-workbook .dialog-actions { display: flex; justify-content: flex-end; gap: 8px; }

.binhlaig-workbook .dialog-actions button { border: 1px solid #cbd5e1; border-radius: 6px; padding: 7px 11px; background: white; }

.binhlaig-workbook .dialog-actions .confirm-delete { color: white; background: #b91c1c; border-color: #b91c1c; }

.binhlaig-workbook .delete-sheet:disabled { opacity: .5; cursor: not-allowed; }

.binhlaig-workbook .resize-handle { position: absolute; border: 0; padding: 0; background: transparent; touch-action: none; }

.binhlaig-workbook .resize-handle:hover, .binhlaig-workbook .resize-handle:focus-visible { background: #24446d; }

.binhlaig-workbook .column-resize { inset: 0 0 0 auto; width: 10px; cursor: col-resize; }

.binhlaig-workbook .row-resize { inset: auto 0 0 0; height: 8px; cursor: row-resize; }
@media (any-pointer: coarse) {
  .binhlaig-workbook .column-resize { width: 22px; border-right: 2px solid #8299bb; }
  .binhlaig-workbook .row-resize { height: 16px; border-bottom: 2px solid #8299bb; }
}

.binhlaig-workbook td[data-cell-address] { position: relative; }
.binhlaig-workbook .range-handle { position: absolute; right: 0; bottom: 0; width: 13px; height: 13px; z-index: 1; touch-action: none; cursor: crosshair; }
.binhlaig-workbook .range-handle::after { content: ""; position: absolute; right: 1px; bottom: 1px; width: 7px; height: 7px; background: #2563eb; border: 1px solid white; }
@media (any-pointer: coarse) { .binhlaig-workbook .range-handle { width: 23px; height: 18px; } }

.binhlaig-workbook td.has-picker .range-handle { right: 27px; }
.binhlaig-workbook td.has-picker button.selected { padding-right: 29px; }

.binhlaig-workbook td .cell-picker { position: absolute; right: 2px; top: 50%; transform: translateY(-50%); display: grid; place-items: center; width: 24px; height: 22px; padding: 0; border-radius: 4px; color: #24446d; background: #e7eef9; cursor: pointer; }

.binhlaig-workbook td .cell-picker:hover { background: #d5e0ef; }

.binhlaig-workbook td button[data-operand=true] { box-shadow: inset 0 0 0 2px #2563eb; }
.binhlaig-workbook td button[data-range=true] { box-shadow: inset 0 0 0 2px #2563eb; }
.binhlaig-workbook td button.selected { background: #e7eef9; outline: 2px solid #24446d; outline-offset: -2px; }

.binhlaig-workbook { background: #fff; color: #0f172a; font: 14px system-ui, sans-serif; }

`
