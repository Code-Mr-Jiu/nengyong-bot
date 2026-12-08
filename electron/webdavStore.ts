import fs from 'node:fs'
import type { BackupConnection } from '../shared/backup'
import { strings } from '../shared/strings'
import { decodeXml, httpRequest } from './backupHttp'
import type { BackupStore } from './backupStore'

type WebdavConnection = Extract<BackupConnection, { kind: 'webdav' }>

const PROPFIND_BODY = Buffer.from(
  '<?xml version="1.0" encoding="utf-8"?><propfind xmlns="DAV:"><prop><resourcetype/></prop></propfind>',
)

/** Backups in a WebDAV folder: a cloud drive like Jianguoyun, or a NAS. Basic authentication, over the address given. */
export function createWebdavStore(connection: WebdavConnection, password: string): BackupStore {
  const folders = connection.folder.split('/').filter(Boolean)
  const base = new URL(connection.url.endsWith('/') ? connection.url : `${connection.url}/`)
  const root = new URL(folderPath(folders), base)
  const authorization = `Basic ${Buffer.from(`${connection.username}:${password}`).toString('base64')}`

  const urlOf = (name: string) => new URL(name.split('/').map(encodeURIComponent).join('/'), root)
  const expect = async (request: Promise<{ status: number; body: Buffer }>, alsoFine: number[] = []) => {
    const response = await request
    if (!isOk(response.status) && !alsoFine.includes(response.status)) throw webdavError(response.status)
    return response
  }

  const propfind = (url: URL, depth: '0' | '1') =>
    expect(
      httpRequest({
        method: 'PROPFIND',
        url,
        headers: { authorization, depth, 'content-type': 'application/xml' },
        body: PROPFIND_BODY,
      }),
      [404],
    )
  const namesIn = async (url: URL) => {
    const { status, body } = await propfind(url, '1')
    if (status === 404) return []
    const own = lastSegment(url.pathname)
    return [...body.toString('utf8').matchAll(/<(?:[\w-]+:)?href>([^<]*)<\/(?:[\w-]+:)?href>/g)]
      .map((match) => lastSegment(match[1] ?? ''))
      .filter((name) => name !== '' && name !== own)
  }

  return {
    async check() {
      // each folder from the address down: MKCOL answers 405 for one already there, and also where no folder can be made
      const ownFolders = folders.map((_, index) => new URL(folderPath(folders.slice(0, index + 1)), base))
      for (const url of ownFolders)
        await expect(httpRequest({ method: 'MKCOL', url, headers: { authorization } }), [405, 409])
      // a web page answers MKCOL with 405 too, so only a WebDAV multistatus proves the folder is really there
      const { status } = await propfind(root, '0')
      if (status === 404 && (await propfind(base, '0')).status === 404) throw webdavError(404)
      if (status === 404) throw new Error(strings().backup.errors.noNewFolder(await namesIn(base)))
      if (status !== 207) throw new Error(strings().backup.errors.notWebdav)
      for (const url of [new URL('snapshots/', root), new URL('blobs/', root)])
        await expect(httpRequest({ method: 'MKCOL', url, headers: { authorization } }), [405])
    },
    list: (folder) => namesIn(urlOf(`${folder}/`)),
    async read(name) {
      const { status, body } = await expect(
        httpRequest({ method: 'GET', url: urlOf(name), headers: { authorization } }),
        [404],
      )
      return status === 404 ? null : body
    },
    async write(name, data) {
      await expect(httpRequest({ method: 'PUT', url: urlOf(name), headers: { authorization }, body: data }))
    },
    async upload(name, file) {
      const { size } = await fs.promises.stat(file)
      await expect(
        httpRequest({ method: 'PUT', url: urlOf(name), headers: { authorization }, body: { file, bytes: size } }),
      )
    },
    async download(name, file) {
      await expect(httpRequest({ method: 'GET', url: urlOf(name), headers: { authorization }, toFile: file }))
    },
    async remove(name) {
      await expect(httpRequest({ method: 'DELETE', url: urlOf(name), headers: { authorization } }), [404])
    },
  }
}

const folderPath = (folders: string[]) => folders.map((folder) => `${encodeURIComponent(folder)}/`).join('')

const isOk = (status: number) => status >= 200 && status < 300

function lastSegment(href: string): string {
  const decoded = decodeXml(href).replace(/\/+$/, '')
  const segment = decoded.slice(decoded.lastIndexOf('/') + 1)
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment // not percent-encoded after all
  }
}

function webdavError(status: number): Error {
  const words = strings().backup.errors
  switch (status) {
    case 401:
      return new Error(words.webdavAuth)
    case 403:
      return new Error(words.forbidden)
    case 404:
    case 409:
      return new Error(words.notFound)
    case 405:
      return new Error(words.notWebdav)
    case 507:
      return new Error(words.full)
    case 429:
    case 503:
      return new Error(words.tooMany)
    default:
      return new Error(words.httpStatus(status))
  }
}
