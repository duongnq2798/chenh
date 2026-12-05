/** /terms states who answers for a signed board, how to report one, and what Chênh can and cannot do about it. */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import Terms from '../app/terms/page'

const text = renderToStaticMarkup(createElement(Terms))
  .replace(/<[^>]+>/g, ' ')
  .replace(/&#x27;|&apos;/g, "'")
  .replace(/&quot;/g, '"')
  .replace(/\s+/g, ' ')

describe('/terms user content', () => {
  it('says the person who signs a board is responsible for it, and Chênh does not check prices are true', () => {
    expect(text).toContain('Reports people sign')
    expect(text).toMatch(/The person who signs a board is responsible for it/)
    expect(text).toMatch(/does not check that the prices are true/)
  })

  it('says how to report a board, with the transaction signature', () => {
    expect(renderToStaticMarkup(createElement(Terms))).toContain('href="https://github.com/duongnq2798/chenh/issues"')
    expect(text).toMatch(/transaction signature/)
  })

  it('says Chênh may hide a report from the feed but cannot change or delete it on chain', () => {
    expect(text).toMatch(/may hide a report from the list in the app and from \/api\/feed/)
    expect(text).toMatch(/cannot change or delete it: the transaction stays on Solana devnet/)
  })

  it('names both daily limits: per address, and the total Chênh pays the devnet fee for', () => {
    expect(text).toMatch(/how many reports one address can send per day/)
    expect(text).toMatch(/how many reports Chênh pays the devnet fee for each day in total/)
  })
})
