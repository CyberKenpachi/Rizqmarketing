import { SITE, abs, plain } from './content';

export const ORG_ID = `${SITE}/#organization`;
export const WEBSITE_ID = `${SITE}/#website`;

type Node = Record<string, unknown> & { '@type'?: string | string[]; '@id'?: string };

type Settings = {
  businessName: string;
  description: string;
  logo: string;
  email: string;
  phone?: string;
  address?: Record<string, string | undefined>;
  areaServed?: string;
  languages: string[];
  socialLinks: { label: string; url: string }[];
  knowsAbout?: string[];
};
type ServiceLite = { title: string; slug: string; serviceType?: string; summary: string };
type Offer = { title: string; text: string };

export const organizationNode = (s: Settings, services: ServiceLite[]) => ({
  '@type': 'Organization',
  '@id': ORG_ID,
  name: s.businessName,
  url: `${SITE}/`,
  logo: { '@type': 'ImageObject', url: abs(s.logo) },
  image: abs(s.logo),
  description: s.description,
  email: s.email,
  ...(s.phone ? { telephone: s.phone } : {}),
  contactPoint: {
    '@type': 'ContactPoint',
    email: s.email,
    ...(s.phone ? { telephone: s.phone } : {}),
    contactType: 'business inquiries',
    url: `${SITE}/contact`,
  },
  ...(s.address && Object.values(s.address).some(Boolean)
    ? {
        address: {
          '@type': 'PostalAddress',
          streetAddress: s.address.street,
          addressLocality: s.address.city,
          addressRegion: s.address.region,
          postalCode: s.address.postalCode,
          addressCountry: s.address.country,
        },
      }
    : {}),
  ...(s.areaServed ? { areaServed: s.areaServed } : {}),
  ...(s.languages.length ? { knowsLanguage: s.languages } : {}),
  ...(s.knowsAbout?.length ? { knowsAbout: s.knowsAbout } : {}),
  ...(s.socialLinks.length ? { sameAs: s.socialLinks.map((l) => l.url) } : {}),
  hasOfferCatalog: {
    '@type': 'OfferCatalog',
    name: `${s.businessName} Services`,
    itemListElement: services.map((v) => ({
      '@type': 'Offer',
      itemOffered: { '@type': 'Service', name: v.title, url: `${SITE}/services/${v.slug}` },
    })),
  },
});

// SearchAction targets the blog search on /blog (?s=term).
export const websiteNode = (s: Settings) => ({
  '@type': 'WebSite',
  '@id': WEBSITE_ID,
  url: `${SITE}/`,
  name: s.businessName,
  publisher: { '@id': ORG_ID },
  potentialAction: {
    '@type': 'SearchAction',
    target: { '@type': 'EntryPoint', urlTemplate: `${SITE}/blog?s={search_term_string}` },
    'query-input': 'required name=search_term_string',
  },
});

export const webPageNode = (p: {
  url: string;
  name: string;
  description: string;
  mainEntityId?: string;
  hasPartId?: string;
  breadcrumbId?: string;
}) => ({
  '@type': 'WebPage',
  '@id': `${p.url}#webpage`,
  url: p.url,
  name: p.name,
  description: p.description,
  isPartOf: { '@id': WEBSITE_ID },
  about: { '@id': ORG_ID },
  publisher: { '@id': ORG_ID },
  ...(p.mainEntityId ? { mainEntity: { '@id': p.mainEntityId } } : {}),
  ...(p.hasPartId ? { hasPart: { '@id': p.hasPartId } } : {}),
  ...(p.breadcrumbId ? { breadcrumb: { '@id': p.breadcrumbId } } : {}),
});

export const breadcrumbNode = (items: { name: string; path: string }[]) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map((it, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name: it.name,
    item: abs(it.path),
  })),
});

export const faqNode = (items: { question: string; answer: string }[]) => ({
  '@type': 'FAQPage',
  mainEntity: items.map((q) => ({
    '@type': 'Question',
    name: q.question,
    acceptedAnswer: { '@type': 'Answer', text: plain(q.answer) },
  })),
});

export const serviceNode = (v: ServiceLite & { description: string; offers?: Offer[] }) => ({
  '@type': 'Service',
  '@id': `${SITE}/services/${v.slug}#service`,
  name: v.title,
  ...(v.serviceType ? { serviceType: v.serviceType } : {}),
  provider: { '@id': ORG_ID },
  description: v.description,
  url: `${SITE}/services/${v.slug}`,
  ...(v.offers?.length
    ? {
        hasOfferCatalog: {
          '@type': 'OfferCatalog',
          name: `${v.title} services`,
          itemListElement: v.offers.map((o) => ({
            '@type': 'Offer',
            itemOffered: { '@type': 'Service', name: o.title, description: o.text },
          })),
        },
      }
    : {}),
});

export const serviceListNode = (services: (ServiceLite & { description: string })[]) => ({
  '@type': 'ItemList',
  itemListElement: services.map((v, i) => ({ position: i + 1, ...serviceNode(v) })),
});

export const articleNode = (a: {
  url: string;
  title: string;
  description: string;
  image?: string;
  published: Date;
  modified?: Date;
}) => ({
  '@type': 'Article',
  '@id': `${a.url}#article`,
  mainEntityOfPage: { '@type': 'WebPage', '@id': a.url },
  headline: a.title,
  description: a.description,
  ...(a.image ? { image: [a.image] } : {}),
  datePublished: a.published.toISOString(),
  dateModified: (a.modified ?? a.published).toISOString(),
  author: { '@id': ORG_ID },
  publisher: { '@id': ORG_ID },
});

const typeOf = (n: Node) => (Array.isArray(n['@type']) ? n['@type'].join('+') : n['@type']);

// Page-level nodes that appear at most once per page; a custom node of the same type
// (without its own @id) is treated as an override of the generated one.
const SINGLETON_TYPES = new Set(['Organization', 'WebSite', 'WebPage', 'BreadcrumbList', 'FAQPage', 'Service', 'Article']);

// Accepts anything an SEO tool hands out: a single node, an array of nodes, a {"@graph": [...]}
// object, optionally wrapped in a <script type="application/ld+json"> tag. Returns [] (and logs)
// on bad JSON so a paste typo can never take the site down.
export function parseCustomSchema(text: string | undefined, label: string): Node[] {
  if (!text?.trim()) return [];
  const body = text.replace(/<script[^>]*>/gi, '').replace(/<\/script>/gi, '').trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch (e) {
    console.warn(`[schema] Ignoring custom JSON-LD on ${label}: ${(e as Error).message}`);
    return [];
  }
  const nodes: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as Node)['@graph'])
      ? ((parsed as Node)['@graph'] as unknown[])
      : [parsed];
  return nodes.filter((n): n is Node => !!n && typeof n === 'object' && !Array.isArray(n) && '@type' in n);
}

// Custom nodes layer on top of generated ones: a match by @id (or by singleton type) merges
// field-by-field with the custom fields winning; anything else is appended as a new node.
export function mergeGraph(generated: Node[], custom: Node[]): Node[] {
  const out = generated.map((n) => ({ ...n }));
  for (const c of custom) {
    const idx = out.findIndex((g) =>
      c['@id'] ? g['@id'] === c['@id'] : SINGLETON_TYPES.has(typeOf(c) ?? '') && typeOf(g) === typeOf(c),
    );
    if (idx === -1) out.push({ ...c });
    else out[idx] = { ...out[idx], ...c, '@id': out[idx]['@id'] ?? c['@id'] };
  }
  return out;
}
