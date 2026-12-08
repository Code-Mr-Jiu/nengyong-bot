import { expect, it } from 'vitest'
import { parseCsv } from './csv'

it('splits rows and fields, with a quoted field holding commas, quotes and a line break', () => {
  expect(parseCsv('名称,金额\r\n"房租,押金",-3000\n"说""明""\n第二行",12\n', ',')).toEqual([
    ['名称', '金额'],
    ['房租,押金', '-3000'],
    ['说"明"\n第二行', '12'],
  ])
})

it('splits a TSV by tabs and keeps empty fields', () => {
  expect(parseCsv('a\t\tc', '\t')).toEqual([['a', '', 'c']])
})
