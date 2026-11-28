import DOMPurify from 'dompurify'

/**
 * Infographics reuse shapes through <use>, which may only point inside the same
 * document: an external or data: target can carry script.
 */
function keepUseLocal(node: Element) {
  if (node.nodeName.toLowerCase() !== 'use') return
  for (const name of ['href', 'xlink:href']) {
    const target = node.getAttribute(name)
    if (target !== null && !target.startsWith('#')) node.removeAttribute(name)
  }
}

/**
 * Strips scripts, event handlers and script URLs from stored SVG or HTML before
 * it is inserted into the page. Needs a DOM: on the server it returns nothing
 * so unclean markup is never rendered there.
 */
export function sanitizeMarkup(markup: string): string {
  if (typeof window === 'undefined') return ''
  DOMPurify.addHook('afterSanitizeAttributes', keepUseLocal)
  try {
    return DOMPurify.sanitize(markup, {
      USE_PROFILES: { html: true, svg: true, svgFilters: true },
      ADD_TAGS: ['use'],
      ADD_ATTR: ['dominant-baseline'],
      FORBID_TAGS: ['form'],
    })
  } finally {
    DOMPurify.removeHook('afterSanitizeAttributes')
  }
}
