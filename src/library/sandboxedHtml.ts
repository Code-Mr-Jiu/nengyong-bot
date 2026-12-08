// a page a bot wrote: nothing but what is inline or a data: URL, so it can neither reach the network nor load the user's files
const PREVIEW_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'"

/** The page with the policy as its very first tag after the doctype, so nothing in it runs before the policy applies. */
export function sandboxedHtml(html: string): string {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${PREVIEW_CSP}">`
  const doctype = /^\s*<!doctype[^>]*>/i.exec(html)?.[0] ?? ''
  return doctype + meta + html.slice(doctype.length)
}
