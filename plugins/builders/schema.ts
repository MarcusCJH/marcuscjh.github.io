import { absoluteUrl } from '../lib/urls.ts';
import { orderedPosts, blogDescription } from '../lib/blog.ts';
import { BLOG_PATH, postUrl, projectUrl, siteContext } from '../lib/site.ts';
import type {
  BlogDocumentSchema,
  BlogSchema,
  BreadcrumbListSchema,
  BreadcrumbTrail,
  PageGraphSchema,
  ItemListSchema,
  PersonSchema,
  PersonStubSchema,
  ProfilePageSchema,
  ProjectListItemSchema,
  ProjectSchemaType,
  SiteData,
  WebsiteSchema,
} from '../types.ts';

/** Projects that are talks/articles rather than software get a CreativeWork type. */
const CREATIVE_WORK_IDS = new Set(['datav-webinar']);

/** Whether a project is described as a CreativeWork rather than software. */
export function isCreativeWork(projectId: string): boolean {
  return CREATIVE_WORK_IDS.has(projectId);
}

/** How a project is typed in schema.org: software, or a talk/article. */
export function projectSchemaType(projectId: string): ProjectSchemaType {
  return isCreativeWork(projectId) ? 'CreativeWork' : 'SoftwareApplication';
}

/**
 * The fields that make an entity a web app, or nothing for a CreativeWork.
 *
 * Said in one place so the `ItemList` on the home page and a project's own
 * page cannot describe the same project differently.
 */
export function softwareFields(projectId: string): {
  applicationCategory?: string;
  operatingSystem?: string;
} {
  return isCreativeWork(projectId)
    ? {}
    : { applicationCategory: 'WebApplication', operatingSystem: 'Web' };
}

/** Reference to the Person entity every document hangs off. */
export function personRef(baseUrl: string): { '@id': string } {
  return { '@id': `${baseUrl}/#person` };
}

/** The same Person, named inline where a page-level entity needs the name. */
export function personStub(baseUrl: string, name: string): PersonStubSchema {
  return { '@type': 'Person', '@id': `${baseUrl}/#person`, name };
}

/**
 * A `BreadcrumbList` from a trail of pages, numbered in order.
 *
 * Positions are assigned here rather than written out: a hand-numbered trail
 * is one edit away from having two second items.
 */
export function breadcrumbList(trail: BreadcrumbTrail): BreadcrumbListSchema {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((entry, index) => ({
      '@type': 'ListItem' as const,
      position: index + 1,
      name: entry.name,
      item: entry.item,
    })),
  };
}

/**
 * The crumb every generated page's trail starts from: the portfolio root.
 *
 * Written out separately on each page type until the contact card made it a
 * third copy. A trail is a public structure — it is what a search result
 * shows above the title — so where it begins is one decision, not three.
 */
export function portfolioTrail(authorName: string, baseUrl: string): BreadcrumbTrail {
  return [{ name: `${authorName} portfolio`, item: `${baseUrl}/` }];
}

/**
 * A page's JSON-LD document: its breadcrumbs, then the one entity it is
 * about.
 *
 * Every generated page emits exactly this shape, and `PageGraphSchema` in
 * `types.ts` has described it since the second one existed; this is that
 * type's value-level twin, so the `@context` string and the order of the
 * graph stop being retyped per page.
 */
export function pageGraph<Entity>(trail: BreadcrumbTrail, entity: Entity): PageGraphSchema<Entity> {
  return {
    '@context': 'https://schema.org',
    '@graph': [breadcrumbList(trail), entity],
  };
}

/** schema.org `Person` describing the site owner (the JSON-LD root entity). */
export function buildPersonSchema(data: SiteData): PersonSchema {
  const { config, social, timeline, skills } = data;
  const { authorName: name, baseUrl } = siteContext(data);
  const currentWork = [...timeline]
    .filter(item => item.category === 'work')
    .sort((a, b) => b.order - a.order)[0];

  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    '@id': `${baseUrl}/#person`,
    name,
    alternateName: config.name,
    url: `${baseUrl}/`,
    ...(config.email ? { email: config.email } : {}),
    ...(config.title ? { jobTitle: config.title } : {}),
    ...(config.summary ? { description: config.summary } : {}),
    ...(currentWork
      ? { worksFor: { '@type': 'Organization' as const, name: currentWork.company } }
      : {}),
    alumniOf: timeline
      .filter(item => item.category === 'education')
      .map(item => ({ '@type': 'EducationalOrganization' as const, name: item.company })),
    hasCredential: timeline
      .filter(item => item.category === 'certification')
      .map(item => ({
        '@type': 'EducationalOccupationalCredential' as const,
        name: item.title,
        credentialCategory: 'Professional Certification',
        recognizedBy: { '@type': 'Organization' as const, name: item.company },
      })),
    knowsAbout: [...new Set(Object.values(skills).flat())],
    sameAs: social
      .filter(item => item.url && !item.url.startsWith('mailto:'))
      .map(item => item.url),
  };
}

/** schema.org `ItemList` of every showcase project, authored by the Person. */
export function buildProjectsSchema(data: SiteData): ItemListSchema {
  const { authorName: name, baseUrl } = siteContext(data);

  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    '@id': `${baseUrl}/#projects`,
    name: `${name}'s software projects`,
    description: `Selected software projects and applications developed by ${name}`,
    itemListElement: data.showcase.map((project, index) => {
      const url = projectUrl(baseUrl, project.id);
      const item: ProjectListItemSchema = {
        '@type': projectSchemaType(project.id),
        name: project.modalContent?.title || project.title,
        ...(project.modalContent?.description
          ? { description: project.modalContent.description }
          : {}),
        ...softwareFields(project.id),
        ...(project.technologies?.length ? { keywords: project.technologies.join(', ') } : {}),
        url,
        mainEntityOfPage: url,
        ...(project.backgroundImage
          ? { image: absoluteUrl(project.backgroundImage, baseUrl) }
          : {}),
        author: personRef(baseUrl),
      };
      return { '@type': 'ListItem' as const, position: index + 1, item };
    }),
  };
}

/**
 * schema.org `Blog` listing every post, authored by the Person.
 *
 * Returned without an `@context` so it can sit inside the blog index's
 * `@graph`; `buildBlogDocumentSchema` adds one for the home page head.
 */
export function buildBlogSchema(data: SiteData): BlogSchema {
  const { authorName: name, baseUrl } = siteContext(data);

  return {
    '@type': 'Blog',
    '@id': `${baseUrl}/#blog`,
    name: `${name}'s blog`,
    description: blogDescription(data),
    url: `${baseUrl}${BLOG_PATH}`,
    author: personRef(baseUrl),
    blogPost: orderedPosts(data).map(post => {
      const url = postUrl(baseUrl, post.id);
      return {
        '@type': 'BlogPosting' as const,
        headline: post.title,
        description: post.intro.join(' '),
        url,
        mainEntityOfPage: url,
        datePublished: post.date,
        ...(post.tags?.length ? { keywords: post.tags } : {}),
        author: personRef(baseUrl),
      };
    }),
  };
}

/** The `Blog` as a standalone JSON-LD document for the home page head. */
export function buildBlogDocumentSchema(data: SiteData): BlogDocumentSchema {
  return { '@context': 'https://schema.org', ...buildBlogSchema(data) };
}

/** schema.org `WebSite` for the portfolio itself. */
export function buildWebsiteSchema(data: SiteData): WebsiteSchema {
  const { authorName: name, baseUrl, jobTitle } = siteContext(data);

  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${baseUrl}/#website`,
    name: `${name} — Portfolio`,
    url: `${baseUrl}/`,
    description: `Personal portfolio of ${name}, ${jobTitle}.`,
    author: personRef(baseUrl),
  };
}

export interface ProfilePageOptions {
  /** Resolved `<title>` for the home page. */
  title: string;
  /** Resolved meta description for the home page. */
  description: string;
  /** ISO timestamp of the last data.json change. */
  dateModified: string;
}

/** schema.org `ProfilePage` wrapper that points at the Person entity. */
export function buildProfilePageSchema(
  data: SiteData,
  options: ProfilePageOptions
): ProfilePageSchema {
  const { authorName, baseUrl } = siteContext(data);

  return {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    '@id': `${baseUrl}/#profile`,
    url: `${baseUrl}/`,
    name: options.title,
    description: options.description,
    dateModified: options.dateModified,
    mainEntity: personStub(baseUrl, authorName),
    isPartOf: { '@id': `${baseUrl}/#website` },
  };
}
