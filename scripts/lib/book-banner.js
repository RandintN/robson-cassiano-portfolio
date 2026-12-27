/**
 * Shared top announcement strip for the paid Amazon book.
 * Consumes BOOK_BANNER from src/app/site-data.ts so Angular and SSG pages
 * never drift in copy, link or rel attributes.
 */
import { BOOK_BANNER } from '../../src/app/site-data.ts';

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const BOOK_BANNER_CSS = `
.book-banner{width:100%;background:linear-gradient(90deg,rgba(223,177,91,.04),rgba(223,177,91,.11) 50%,rgba(223,177,91,.04)),#0e0e12;border-bottom:1px solid rgba(223,177,91,.24);font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif}
.book-banner a.book-banner__link{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:.35rem .75rem;min-height:2.5rem;padding:.45rem 1rem;color:#f4f4f6;text-decoration:none;font-size:.8125rem;line-height:1.35;text-align:center;transition:background-color .2s ease}
.book-banner a.book-banner__link:hover{background:rgba(223,177,91,.08);color:#f4f4f6}
.book-banner a.book-banner__link:focus-visible{outline:2px solid #dfb15b;outline-offset:-2px}
.book-banner .book-banner__badge{display:inline-flex;align-items:center;padding:.12rem .5rem;border-radius:9999px;border:1px solid rgba(223,177,91,.45);background:rgba(223,177,91,.12);color:#dfb15b;font-size:.6875rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;white-space:nowrap}
.book-banner .book-banner__text{display:inline-flex;align-items:center;gap:.45rem;min-width:0}
.book-banner .book-banner__title{color:#f4f4f6;font-weight:700}
.book-banner .book-banner__sep{color:#90909a}
.book-banner .book-banner__sub{color:#d4d4dc}
.book-banner .book-banner__cta{display:inline-flex;align-items:center;gap:.25rem;color:#dfb15b;font-weight:700;white-space:nowrap;transition:color .2s ease}
.book-banner a.book-banner__link:hover .book-banner__cta{color:#f6e0a4;text-decoration:underline;text-underline-offset:3px}
.book-banner .book-banner__arrow{display:inline-block;transition:translate .2s ease}
.book-banner a.book-banner__link:hover .book-banner__arrow{translate:2px 0}
.book-banner .book-banner__sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
@media (max-width:639px){.book-banner a.book-banner__link{font-size:.75rem;gap:.25rem .5rem;padding:.4rem .75rem}.book-banner .book-banner__sep,.book-banner .book-banner__sub{display:none}}
`;

/**
 * Renders the static, always-visible top book banner for SSG pages.
 * @param {'br'|'en'} lang
 */
export function buildBookBanner(lang = 'br') {
  const copy = BOOK_BANNER.copy[lang === 'en' ? 'en' : 'br'];
  return `<aside class="book-banner" aria-label="${escapeHtml(copy.ariaLabel)}">
    <a class="book-banner__link" href="${escapeHtml(BOOK_BANNER.url)}" target="_blank" rel="${escapeHtml(BOOK_BANNER.rel)}">
      <span class="book-banner__badge">${escapeHtml(copy.badge)}</span>
      <span class="book-banner__text">
        <strong class="book-banner__title">${escapeHtml(copy.title)}</strong>
        <span class="book-banner__sep" aria-hidden="true">·</span>
        <span class="book-banner__sub">${escapeHtml(copy.subtitle)}</span>
      </span>
      <span class="book-banner__cta">${escapeHtml(copy.cta)} <span class="book-banner__arrow" aria-hidden="true">&rarr;</span></span>
      <span class="book-banner__sr"> ${escapeHtml(copy.newTabHint)}</span>
    </a>
  </aside>`;
}
