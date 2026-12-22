// 한글(.hwpx) 문서 만들기: 제목 + 표. 한글 2014 이상에서 열림.
import JSZip from 'jszip'
import header from './tpl/header.xml?raw'
import contentHpf from './tpl/content.hpf?raw'
import containerXml from './tpl/container.xml?raw'
import containerRdf from './tpl/container.rdf?raw'
import manifestXml from './tpl/manifest.xml?raw'
import settingsXml from './tpl/settings.xml?raw'
import versionXml from './tpl/version.xml?raw'
import secHead from './tpl/sec_head.xml?raw'
import secPr from './tpl/secpr.xml?raw'

export interface Cell {
  text: string            // 줄바꿈(\n)은 문단으로 나뉨
  colSpan?: number
  rowSpan?: number
  head?: boolean          // 머리글 칸 (굵게, 회색 배경)
  align?: 'left' | 'center'
  color?: string          // 글자색 (예: #1F5FBF)
}
export type Block =
  | { kind: 'title'; text: string; right?: string }
  | { kind: 'text'; text: string; bold?: boolean }
  | { kind: 'table'; rows: (Cell | null)[][]; widths: number[] } // null = 병합으로 가려진 칸

// 추가 글자/문단/테두리 모양 번호 (기본 템플릿 뒤에 덧붙임)
const CH = { title: 7, cell: 8, cellBold: 9, text: 10, textBold: 11 }
const PA = { center: 20, left: 21, right: 22 }
const BF = { plain: 3, head: 4 }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
let pid = 1000
let colors = new Map<string, number>() // 글자색별 추가 글자 모양
const colorCh = (c: string) => { if (!colors.has(c)) colors.set(c, 12 + colors.size); return colors.get(c)! }
const nid = () => String(pid++)

function charPr(id: number, height: number, bold: boolean, color = '#000000') {
  return `<hh:charPr id="${id}" height="${height}" textColor="${color}" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="2"><hh:fontRef hangul="1" latin="1" hanja="1" japanese="1" other="1" symbol="1" user="1"/><hh:ratio hangul="100" latin="100" hanja="100" japanese="100" other="100" symbol="100" user="100"/><hh:spacing hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/><hh:relSz hangul="100" latin="100" hanja="100" japanese="100" other="100" symbol="100" user="100"/><hh:offset hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/>${bold ? '<hh:bold/>' : ''}<hh:underline type="NONE" shape="SOLID" color="#000000"/><hh:strikeout shape="NONE" color="#000000"/><hh:outline type="NONE"/><hh:shadow type="NONE" color="#C0C0C0" offsetX="10" offsetY="10"/></hh:charPr>`
}
function paraPr(id: number, align: string) {
  const m = `<hh:margin><hc:intent value="0" unit="HWPUNIT"/><hc:left value="0" unit="HWPUNIT"/><hc:right value="0" unit="HWPUNIT"/><hc:prev value="0" unit="HWPUNIT"/><hc:next value="0" unit="HWPUNIT"/></hh:margin><hh:lineSpacing type="PERCENT" value="130" unit="HWPUNIT"/>`
  return `<hh:paraPr id="${id}" tabPrIDRef="0" condense="0" fontLineHeight="0" snapToGrid="1" suppressLineNumbers="0" checked="0" textDir="LTR"><hh:align horizontal="${align}" vertical="BASELINE"/><hh:heading type="NONE" idRef="0" level="0"/><hh:breakSetting breakLatinWord="KEEP_WORD" breakNonLatinWord="BREAK_WORD" widowOrphan="0" keepWithNext="0" keepLines="0" pageBreakBefore="0" lineWrap="BREAK"/><hh:autoSpacing eAsianEng="0" eAsianNum="0"/><hp:switch><hp:case hp:required-namespace="http://www.hancom.co.kr/hwpml/2016/HwpUnitChar">${m}</hp:case><hp:default>${m}</hp:default></hp:switch><hh:border borderFillIDRef="2" offsetLeft="0" offsetRight="0" offsetTop="0" offsetBottom="0" connect="0" ignoreMargin="0"/></hh:paraPr>`
}
const headFill = `<hh:borderFill id="${BF.head}" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0"><hh:slash type="NONE" Crooked="0" isCounter="0"/><hh:backSlash type="NONE" Crooked="0" isCounter="0"/><hh:leftBorder type="SOLID" width="0.12 mm" color="#000000"/><hh:rightBorder type="SOLID" width="0.12 mm" color="#000000"/><hh:topBorder type="SOLID" width="0.12 mm" color="#000000"/><hh:bottomBorder type="SOLID" width="0.12 mm" color="#000000"/><hh:diagonal type="SOLID" width="0.1 mm" color="#000000"/><hc:fillBrush><hc:winBrush faceColor="#E7E6E6" hatchColor="#000000" alpha="0"/></hc:fillBrush></hh:borderFill>`

function buildHeader() {
  let h = header
  const add = (list: string, extra: string[]) => {
    h = h.replace(new RegExp(`<hh:${list} itemCnt="(\\d+)">([\\s\\S]*?)</hh:${list}>`), (_, n, body) =>
      `<hh:${list} itemCnt="${+n + extra.length}">${body}${extra.join('')}</hh:${list}>`)
  }
  add('borderFills', [headFill])
  add('charProperties', [charPr(CH.title, 1500, true), charPr(CH.cell, 900, false), charPr(CH.cellBold, 900, true), charPr(CH.text, 1000, false), charPr(CH.textBold, 1000, true),
    ...[...colors.entries()].map(([c, id]) => charPr(id, 900, true, c))])
  add('paraProperties', [paraPr(PA.center, 'CENTER'), paraPr(PA.left, 'LEFT'), paraPr(PA.right, 'RIGHT')])
  return h
}

const para = (text: string, pa: number, ch: number, lead = '') =>
  `<hp:p id="${nid()}" paraPrIDRef="${pa}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">${lead}<hp:run charPrIDRef="${ch}">${text ? `<hp:t>${esc(text)}</hp:t>` : '<hp:t/>'}</hp:run></hp:p>`

const LINE = 900 * 1.3 // 9pt 줄 높이 (HWPUNIT)

function table(rows: (Cell | null)[][], widths: number[], pageWidth: number) {
  const total = widths.reduce((a, b) => a + b, 0)
  const w = widths.map(x => Math.round(x / total * pageWidth))
  const rowH = rows.map(r => Math.max(...r.map(c => c ? c.text.split('\n').length : 1)) * LINE + 400)
  const H = Math.round(rowH.reduce((a, b) => a + b, 0))
  const trs = rows.map((r, ri) => {
    const tcs = r.map((c, ci) => {
      if (!c) return ''
      const cs = c.colSpan ?? 1, rs = c.rowSpan ?? 1
      const cw = w.slice(ci, ci + cs).reduce((a, b) => a + b, 0)
      const ch = Math.round(rowH.slice(ri, ri + rs).reduce((a, b) => a + b, 0))
      const pa = c.align === 'left' ? PA.left : PA.center
      const ps = c.text.split('\n').map(t => para(t, pa, c.color ? colorCh(c.color) : c.head ? CH.cellBold : CH.cell)).join('')
      return `<hp:tc name="" header="0" hasMargin="0" protect="0" editable="0" dirty="0" borderFillIDRef="${c.head ? BF.head : BF.plain}"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${ps}</hp:subList><hp:cellAddr colAddr="${ci}" rowAddr="${ri}"/><hp:cellSpan colSpan="${cs}" rowSpan="${rs}"/><hp:cellSz width="${cw}" height="${ch}"/><hp:cellMargin left="283" right="283" top="141" bottom="141"/></hp:tc>`
    }).join('')
    return `<hp:tr>${tcs}</hp:tr>`
  }).join('')
  const tbl = `<hp:tbl id="${nid()}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${rows.length}" colCnt="${widths.length}" cellSpacing="0" borderFillIDRef="${BF.plain}" noAdjust="0"><hp:sz width="${w.reduce((a, b) => a + b, 0)}" widthRelTo="ABSOLUTE" height="${H}" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="0" right="0" top="0" bottom="0"/><hp:inMargin left="283" right="283" top="141" bottom="141"/>${trs}</hp:tbl>`
  return `<hp:p id="${nid()}" paraPrIDRef="${PA.center}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="${CH.cell}">${tbl}</hp:run></hp:p>`
}

export async function makeHwpx(blocks: Block[], opts: { landscape?: boolean } = {}): Promise<Blob> {
  const A4W = 59528, A4H = 84186, margin = 2835 // 1cm
  // 용지 방향: WIDELY = 세로, NARROWLY = 가로
  const sp = secPr
    .replace(/landscape="\w+" width="\d+" height="\d+"/, `landscape="${opts.landscape ? 'NARROWLY' : 'WIDELY'}" width="${A4W}" height="${A4H}"`)
    .replace(/<hp:margin [^>]*\/>/, `<hp:margin header="1417" footer="1417" gutter="0" left="${margin}" right="${margin}" top="${margin}" bottom="${margin}"/>`)
  const pageWidth = (opts.landscape ? A4H : A4W) - margin * 2 - 200
  colors = new Map()
  let body = ''
  blocks.forEach((b, i) => {
    const lead = i === 0 ? sp : ''
    if (b.kind === 'title') {
      if (i > 0) body += para('', PA.left, CH.text)
      body += para(b.text, PA.center, CH.title, lead)
      if (b.right) body += para(b.right, PA.right, CH.textBold)
    } else if (b.kind === 'text') body += para(b.text, PA.left, b.bold ? CH.textBold : CH.text, lead)
    else {
      if (lead) body += para('', PA.left, CH.text, lead)
      body += table(b.rows, b.widths, pageWidth)
    }
  })
  const section = secHead + body + '</hs:sec>'
  const zip = new JSZip()
  const add = zip.file.bind(zip)
  ;(zip as any).file = (n: string, d: any, o: any = {}) => add(n, d, { createFolders: false, ...o })
  zip.file('mimetype', 'application/hwp+zip', { compression: 'STORE' })
  zip.file('version.xml', versionXml)
  zip.file('Contents/header.xml', buildHeader())
  zip.file('Contents/section0.xml', section)
  zip.file('Contents/content.hpf', contentHpf)
  zip.file('settings.xml', settingsXml)
  zip.file('Preview/PrvText.txt', blocks.filter(b => b.kind !== 'table').map(b => (b as any).text).join('\n'))
  zip.file('META-INF/container.xml', containerXml)
  zip.file('META-INF/container.rdf', containerRdf)
  zip.file('META-INF/manifest.xml', manifestXml)
  return zip.generateAsync({ type: 'blob', mimeType: 'application/hwp+zip', compression: 'DEFLATE' })
}

export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
