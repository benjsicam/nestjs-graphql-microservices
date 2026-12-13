/** How much of a post's body a list shows. */
export const EXCERPT_LENGTH = 220

const ELLIPSIS = '…'

/** The start of a post's body, on one line, cut at `length` characters (code points, so that no emoji is split). */
export const excerpt = (body: string, length = EXCERPT_LENGTH): string => {
  const characters = Array.from(body.replace(/\s+/g, ' ').trim())

  return characters.length > length ? `${characters.slice(0, length).join('').trimEnd()}${ELLIPSIS}` : characters.join('')
}
