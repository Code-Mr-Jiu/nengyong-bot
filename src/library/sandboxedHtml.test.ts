import { expect, it } from 'vitest'
import { sandboxedHtml } from './sandboxedHtml'

it('puts the policy right after the doctype, before anything of the page', () => {
  const page = sandboxedHtml('<!DOCTYPE html><html><head><script>fetch("https://x")</script>')
  expect(page.startsWith('<!DOCTYPE html><meta http-equiv="Content-Security-Policy"')).toBe(true)
  expect(page.indexOf('Content-Security-Policy')).toBeLessThan(page.indexOf('<script>'))
})

it('puts the policy first in a page without a doctype', () => {
  expect(sandboxedHtml('<script>1</script>').startsWith('<meta http-equiv="Content-Security-Policy"')).toBe(true)
})
