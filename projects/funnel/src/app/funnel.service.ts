import { Injectable } from '@angular/core';
import { FUNNEL } from './funnel.config';

type FunnelEvent =
  | 'page_view'
  | 'download'
  | 'offer_view'
  | 'lead'
  | 'checkout_click'
  | 'purchase';

type PosthogWindow = Window & {
  posthog?: { capture(event: string, properties?: Record<string, unknown>): void };
};

const KEYS = {
  source: 'rc_funnel_de',
  visitor: 'rc_funnel_vid',
} as const;

@Injectable({ providedIn: 'root' })
export class FunnelService {
  private get hasWindow(): boolean {
    return typeof window !== 'undefined';
  }

  track(event: FunnelEvent, meta?: Record<string, unknown>): void {
    if (!this.hasWindow) return;
    // O PostHog já registra a visita sozinho ($pageview).
    if (event !== 'page_view') {
      try {
        (window as PosthogWindow).posthog?.capture(`funnel_${event}`, { funnel: 't3' });
      } catch {
        // Tracking never blocks the funnel.
      }
    }
    const { v, de } = this.attribution();
    const payload = JSON.stringify({ e: event, v, de, meta: meta ?? {} });
    try {
      void fetch(FUNNEL.eventEndpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Tracking never blocks the funnel.
    }
  }

  private attribution(): { v: string; de: string } {
    const params = new URLSearchParams(window.location.search);
    const clean = (value: string) =>
      String(value ?? '')
        .replace(/[^\p{L}\p{N} ._:-]/gu, '')
        .trim()
        .slice(0, 50);

    const utm = ['utm_source', 'utm_campaign', 'utm_content']
      .map((key) => clean(params.get(key) ?? ''))
      .filter(Boolean);

    let referrer = '';
    try {
      const host = new URL(document.referrer).hostname.replace(/^(www|l|lm|m)\./, '');
      if (host && host !== window.location.hostname && !/stripe\.com$/.test(host)) {
        const known: Record<string, string> = {
          't.co': 'x',
          'x.com': 'x',
          'twitter.com': 'x',
          'instagram.com': 'instagram',
          'facebook.com': 'facebook',
          'google.com': 'google',
          'google.com.br': 'google',
        };
        referrer = known[host] ?? host;
      }
    } catch {
      referrer = '';
    }

    const fresh = clean(params.get('de') ?? '') || utm.join(' / ') || (params.has('fbclid') && !referrer ? 'meta' : referrer);
    let de = '';
    try {
      const saved = JSON.parse(this.localGet(KEYS.source) ?? '{}') as { de?: string; t?: number };
      const previous = Date.now() - Number(saved.t ?? 0) < 2592e6 && saved.de ? saved.de : '';
      const keepReferral = /^amigo-/.test(previous) && !/^amigo-/.test(fresh);
      de = keepReferral ? previous : fresh || previous;
      if (fresh && !keepReferral) this.localSet(KEYS.source, JSON.stringify({ de, t: Date.now() }));
    } catch {
      de = fresh;
    }

    let v = this.localGet(KEYS.visitor);
    if (!/^[\w-]{16,40}$/.test(v ?? '')) {
      v = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
      this.localSet(KEYS.visitor, v);
    }
    return { v: v ?? '', de };
  }

  private localGet(key: string): string | null {
    try {
      return this.hasWindow ? window.localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  }

  private localSet(key: string, value: string): void {
    try {
      if (this.hasWindow) window.localStorage.setItem(key, value);
    } catch {
      // Storage can be disabled.
    }
  }
}
