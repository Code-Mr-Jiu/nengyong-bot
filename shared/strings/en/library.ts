import type { Strings } from '../../strings'

export const library: Strings['library'] = {
  title: (bot) => `${bot}'s library`,
  list: 'Files',
  loading: 'Loading…',
  failed: (reason) => `Couldn't read it: ${reason}`,
  close: 'Close',
  view: 'View',
  preview: 'Preview',
  source: 'Source',
  modifiedAt: (when) => `Modified ${when}`,
  unsaved: 'Changed, not saved yet',
  save: 'Save',
  discard: 'Discard changes',
  saved: (bot) => `Saved. ${bot} will know you changed it next turn`,
  saveFailed: (reason) => `Couldn't save: ${reason}`,
  history: 'Version history',
  reveal: 'Show in Finder',
  openDefault: 'Open with default app',
  actionFailed: (reason) => `Couldn't open it: ${reason}`,
  notText: "This file isn't text, or it's too big to show here.",
  htmlNote: "Sandboxed preview: no network, can't read your files, like a mini app",
  badJson: (line) =>
    line === null ? 'Not valid JSON. Fix it to save' : `Line ${line} isn't valid JSON. Fix it to save`,
  tableCut: (shown) => `Showing the first ${shown} rows; the rest is in the source`,
  conflict: {
    title: 'This file changed while you were editing; your changes are not saved yet',
    look: 'See what changed',
    overwrite: 'Keep mine',
    drop: 'Drop mine',
  },
  versions: {
    list: 'Versions',
    empty: 'No versions recorded yet: files written by commands or coding agents keep none. Saving here starts them.',
    number: (n) => `Version ${n}`,
    byUser: 'Edited by you',
    byBot: (bot) => `Written by ${bot}`,
    restore: 'Restore this version',
    first: 'The first version, in full',
    same: 'Same as the version before',
  },
  confirm: {
    title: 'Discard unsaved changes?',
    body: 'Your changes will be lost; the file stays as it was.',
    discard: 'Discard',
  },
  ask: 'Ask it to change this',
  askAbout: (file, lines, excerpt) =>
    `"${file}"${lines ? ` ${lines}` : ''}:\n${excerpt
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n')}\n\n`,
  lines: (from, to) => (from === to ? `line ${from}` : `lines ${from}–${to}`),
}
