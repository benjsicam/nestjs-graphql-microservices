/** How much of a post's body a list shows. */
export const EXCERPT_LENGTH = 220

const ELLIPSIS = '…'

export const excerpt = (body: string, length = EXCERPT_LENGTH): string => {
  const flat = body.replace(/\s+/g, ' ').trim()

  return flat.length > length ? `${flat.slice(0, length).trimEnd()}${ELLIPSIS}` : flat
}
