export const library = {
  title: (bot: string) => `${bot}的资料库`,
  list: '文件',
  loading: '读取中…',
  failed: (reason: string) => `读不出来：${reason}`,
  close: '关闭',
  view: '显示方式',
  preview: '预览',
  source: '源码',
  modifiedAt: (when: string) => `修改于 ${when}`,
  unsaved: '有修改，还没保存',
  save: '保存',
  discard: '放弃修改',
  saved: (bot: string) => `已保存，${bot}下一轮会知道你改了它`,
  saveFailed: (reason: string) => `没保存成功：${reason}`,
  history: '版本历史',
  reveal: '在 Finder 中显示',
  openDefault: '用默认应用打开',
  actionFailed: (reason: string) => `没打开：${reason}`,
  notText: '这个文件不是文本，或者太大，这里不显示。',
  htmlNote: '沙箱预览：不联网，读不到你的文件，和小程序一样',
  badJson: (line: number | null) =>
    line === null ? '不是有效的 JSON，改好才能保存' : `第 ${line} 行格式不对，改好才能保存`,
  tableCut: (shown: number) => `只显示前 ${shown} 行，全部内容在源码里`,
  conflict: {
    title: '你编辑时，这个文件被改过了；你的修改还没保存',
    look: '看它改了什么',
    overwrite: '用我的覆盖',
    drop: '放弃我的',
  },
  versions: {
    list: '版本',
    empty: '还没有记下的版本：命令和编程 Agent 写的不留版本，你在这里保存一次就开始记。',
    number: (n: number) => `第 ${n} 版`,
    byUser: '你改的',
    byBot: (bot: string) => `${bot}写的`,
    restore: '恢复到这一版',
    first: '第一版，下面是它的全文',
    same: '和上一版一样',
  },
  confirm: {
    title: '放弃没保存的修改？',
    body: '改动会丢掉，文件还是原来的样子。',
    discard: '放弃修改',
  },
  ask: '让它改这段',
  askAbout: (file: string, lines: string, excerpt: string) =>
    `「${file}」${lines}这段：\n${excerpt
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n')}\n\n`,
  lines: (from: number, to: number) => (from === to ? `第 ${from} 行` : `第 ${from}–${to} 行`),
}
