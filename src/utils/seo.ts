const SITE_ORIGIN = 'https://www.reformatec.com';

export interface BreadcrumbSchemaItem {
  name: string;
  path: string;
}

export interface FaqSchemaItem {
  question: string;
  answer: string;
}

export interface ArticleSchemaItem {
  headline: string;
  description: string;
  section?: string;
}

export interface PageSeoMeta {
  title: string;
  description: string;
  path: string;
  noindex?: boolean;
  breadcrumbs?: BreadcrumbSchemaItem[];
  faqs?: FaqSchemaItem[];
  article?: ArticleSchemaItem;
}

function setMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let tag = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

function setCanonical(url: string) {
  let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

function setDynamicJsonLd(id: string, payload: Record<string, unknown> | null) {
  const existing = document.getElementById(id);
  if (!payload) {
    if (existing) existing.remove();
    return;
  }
  let script = existing as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = id;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(payload);
}

export function applyPageSeo({
  title,
  description,
  path,
  noindex = false,
  breadcrumbs,
  faqs,
  article,
}: PageSeoMeta) {
  const cleanPath = path === '/' ? '/' : path.replace(/\/+$/, '');
  const canonicalUrl = `${SITE_ORIGIN}${cleanPath}`;

  document.title = title;
  setMetaTag('name', 'description', description);
  setMetaTag('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow');
  setCanonical(canonicalUrl);

  setMetaTag('property', 'og:title', title);
  setMetaTag('property', 'og:description', description);
  setMetaTag('property', 'og:url', canonicalUrl);

  setMetaTag('name', 'twitter:title', title);
  setMetaTag('name', 'twitter:description', description);

  if (!noindex && breadcrumbs && breadcrumbs.length > 0) {
    setDynamicJsonLd('ld-dynamic-breadcrumb', {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbs.map((item, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: item.name,
        item: `${SITE_ORIGIN}${item.path === '/' ? '/' : item.path.replace(/\/+$/, '')}`,
      })),
    });
  } else {
    setDynamicJsonLd('ld-dynamic-breadcrumb', null);
  }

  if (!noindex && faqs && faqs.length > 0) {
    setDynamicJsonLd('ld-dynamic-faq', {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqs.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.answer,
        },
      })),
    });
  } else {
    setDynamicJsonLd('ld-dynamic-faq', null);
  }

  if (!noindex && article) {
    setMetaTag('property', 'og:type', 'article');
    setDynamicJsonLd('ld-dynamic-article', {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: article.headline,
      description: article.description,
      articleSection: article.section,
      inLanguage: 'es-ES',
      mainEntityOfPage: canonicalUrl,
      publisher: {
        '@type': 'Organization',
        name: 'Reformatec',
        url: SITE_ORIGIN,
      },
      author: {
        '@type': 'Organization',
        name: 'Reformatec',
        url: SITE_ORIGIN,
      },
    });
  } else {
    setMetaTag('property', 'og:type', 'website');
    setDynamicJsonLd('ld-dynamic-article', null);
  }
}
