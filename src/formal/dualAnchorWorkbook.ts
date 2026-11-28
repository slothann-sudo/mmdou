import type { ExportCell, ExportRow } from './dualAnchorResults.ts'
import { dualAnchorSheets, includeDualAnchorExportField } from './dualAnchorResults.ts'

export type DualAnchorTables = {
  classificationOnly?: boolean
  summary: ExportRow[]; trials: ExportRow[]; guardEvents: ExportRow[]; clicks: ExportRow[]; uavEvents: ExportRow[]; anchorEvents: ExportRow[]; fieldDefinitions: ExportRow[]
}
const tableKeys = ['summary', 'trials', 'guardEvents', 'clicks', 'uavEvents', 'anchorEvents'] as const
export function workbookTables(data: DualAnchorTables) {
  return [...dualAnchorSheets.map((sheet, index) => ({ name: sheet.name, headers: sheet.fields.map(item => item.key).filter(key => includeDualAnchorExportField(key, data.trials)), rows: data[tableKeys[index]] })), { name: '字段说明', headers: ['sheet_name', 'field_name', 'chinese_name', 'data_type', 'unit', 'definition', 'data_source', 'missing_rule'], rows: data.fieldDefinitions }]
}
function xml(value: string) { return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;') }
function column(index: number) { let result = ''; for (let n = index + 1; n; n = Math.floor((n - 1) / 26)) result = String.fromCharCode(65 + (n - 1) % 26) + result; return result }
function cell(value: ExportCell | undefined, address: string, threeDecimals = false) {
  if (value === null || value === undefined || typeof value === 'number' && !Number.isFinite(value)) return ''
  if (typeof value === 'number') return `<c r="${address}"${threeDecimals ? ' s="1"' : ''}><v>${value}</v></c>`
  if (typeof value === 'boolean') return `<c r="${address}" t="b"><v>${value ? 1 : 0}</v></c>`
  return `<c r="${address}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`
}
function worksheet(headers: string[], rows: ExportRow[]) {
  const all = [Object.fromEntries(headers.map(key => [key, key])), ...rows]
  const sheetRows = all.map((row, index) => `<row r="${index + 1}">${headers.map((key, cellIndex) => cell(row[key], `${column(cellIndex)}${index + 1}`, ['critical_target_response_time_s', 'response_time_s', 'first_response_time_s', 'first_response_mean_s', 'correct_classification_mean_s', 'classification_mean_s', 'classification_response_time_s'].includes(key))).join('')}</row>`).join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${column(headers.length - 1)}${all.length}"/><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><sheetData>${sheetRows}</sheetData></worksheet>`
}

const encoder = new TextEncoder()
const crcTable = Array.from({ length: 256 }, (_, index) => { let n = index; for (let bit = 0; bit < 8; bit++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0 })
function crc32(bytes: Uint8Array) { let value = 0xffffffff; for (const byte of bytes) value = crcTable[(value ^ byte) & 255] ^ value >>> 8; return (value ^ 0xffffffff) >>> 0 }
function word(value: number) { return [value & 255, value >>> 8 & 255] }
function dword(value: number) { return [...word(value), ...word(value >>> 16)] }
export function zipFiles(files: { name: string; data: Uint8Array }[]) {
  const chunks: Uint8Array[] = [], directory: Uint8Array[] = []
  let offset = 0
  for (const file of files) {
    const name = encoder.encode(file.name), size = file.data.length, checksum = crc32(file.data)
    const local = Uint8Array.from([...dword(0x04034b50), ...word(20), ...word(0x0800), ...word(0), ...word(0), ...word(0), ...dword(checksum), ...dword(size), ...dword(size), ...word(name.length), ...word(0), ...name])
    const central = Uint8Array.from([...dword(0x02014b50), ...word(20), ...word(20), ...word(0x0800), ...word(0), ...word(0), ...word(0), ...dword(checksum), ...dword(size), ...dword(size), ...word(name.length), ...word(0), ...word(0), ...word(0), ...word(0), ...dword(0), ...dword(offset), ...name])
    chunks.push(local, file.data); directory.push(central); offset += local.length + size
  }
  const directorySize = directory.reduce((total, part) => total + part.length, 0)
  chunks.push(...directory, Uint8Array.from([...dword(0x06054b50), ...word(0), ...word(0), ...word(files.length), ...word(files.length), ...dword(directorySize), ...dword(offset), ...word(0)]))
  const total = chunks.reduce((n, chunk) => n + chunk.length, 0), output = new Uint8Array(total)
  let start = 0
  for (const chunk of chunks) { output.set(chunk, start); start += chunk.length }
  return output
}
export function createDualAnchorXlsx(data: DualAnchorTables) {
  const sheets = workbookTables(data)
  const contentTypes = `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((sheet, index) => `<sheet name="${xml(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join('')}</sheets></workbook>`
  const relationships = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`
  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.000"/></numFmts><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>'
  const entries = [
    { name: '[Content_Types].xml', data: encoder.encode(contentTypes) },
    { name: '_rels/.rels', data: encoder.encode('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>') },
    { name: 'xl/workbook.xml', data: encoder.encode(workbook) }, { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(relationships) }, { name: 'xl/styles.xml', data: encoder.encode(styles) },
    ...sheets.map((sheet, index) => ({ name: `xl/worksheets/sheet${index + 1}.xml`, data: encoder.encode(worksheet(sheet.headers, sheet.rows)) })),
  ]
  return zipFiles(entries)
}
export function csvText(headers: readonly string[], rows: readonly ExportRow[]) {
  const quote = (value: ExportCell | undefined) => `"${(value === null || value === undefined ? '' : String(value)).replace(/"/g, '""')}"`
  return '\uFEFF' + [headers.map(quote).join(','), ...rows.map(row => headers.map(key => quote(row[key])).join(','))].join('\r\n')
}
export function createDualAnchorCsvZip(data: DualAnchorTables) {
  return zipFiles(workbookTables(data).map(sheet => ({ name: `${sheet.name}.csv`, data: encoder.encode(csvText(sheet.headers, sheet.rows)) })))
}
