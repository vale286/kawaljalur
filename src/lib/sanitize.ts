import sanitizeHtmlLib from 'sanitize-html';

export function sanitizeApiHtml(html: string | null | undefined): string {
  if (!html || typeof html !== 'string') return '';
  return sanitizeHtmlLib(html, {
    allowedTags: ['p', 'br', 'b', 'strong', 'i', 'em', 'u', 'ul', 'ol', 'li', 'span'],
    allowedAttributes: {},
    disallowedTagsMode: 'discard',
  }).trim();
}

export function stripHtmlToText(html: string | null | undefined): string {
  if (!html || typeof html !== 'string') return '';
  const stripped = sanitizeHtmlLib(html, {
    allowedTags: [],
    allowedAttributes: {},
  });
  return stripped.replace(/\s+/g, ' ').trim();
}

