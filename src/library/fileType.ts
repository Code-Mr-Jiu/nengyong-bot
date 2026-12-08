import { imageType } from '../../shared/attachment'

/** How the library dialog shows a file: text of these kinds has a preview beside its source; other text has only the source. */
export type FileType = 'markdown' | 'html' | 'json' | 'table' | 'image' | 'text'

const TYPE_BY_EXTENSION = new Map<string, FileType>([
  ['md', 'markdown'],
  ['markdown', 'markdown'],
  ['html', 'html'],
  ['htm', 'html'],
  ['json', 'json'],
  ['csv', 'table'],
  ['tsv', 'table'],
])

export function fileTypeOf(path: string): FileType {
  if (imageType(path)) return 'image'
  return TYPE_BY_EXTENSION.get(path.slice(path.lastIndexOf('.') + 1).toLowerCase()) ?? 'text'
}

export const hasPreview = (type: FileType) => type !== 'text' && type !== 'image'
