import { expect, it } from 'vitest'
import { jsonProblem } from './FilePreview'

it('reads a JSON file saved with a byte order mark', () => {
  expect(jsonProblem('﻿{"name": "notes"}')).toBeNull()
})
