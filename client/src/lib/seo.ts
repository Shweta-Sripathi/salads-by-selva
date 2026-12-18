import { useEffect } from 'react';

interface SeoOptions {
  title: string;
  description?: string;
  jsonLd?: Record<string, unknown>;
}

/**
 * Updates document title, meta description, and Schema.org JSON-LD structured data for SEO.
 */
export function useSeo({ title, description, jsonLd }: SeoOptions) {
  useEffect(() => {
    document.title = title;

    if (description) {
      let meta = document.querySelector('meta[name="description"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute('name', 'description');
        document.head.appendChild(meta);
      }
      meta.setAttribute('content', description);
    }

    const scriptId = 'salads-by-selva-jsonld';
    const existing = document.getElementById(scriptId);
    if (existing) existing.remove();

    if (jsonLd) {
      const script = document.createElement('script');
      script.id = scriptId;
      script.type = 'application/ld+json';
      script.textContent = JSON.stringify(jsonLd);
      document.head.appendChild(script);
    }

    return () => {
      const el = document.getElementById(scriptId);
      if (el) el.remove();
    };
  }, [title, description, JSON.stringify(jsonLd || null)]);
}
