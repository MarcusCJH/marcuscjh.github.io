/**
 * Build-time shapes for the data that drives SSG/SEO generation.
 *
 * What the build *reads* is `public/data.json`, and that file is described
 * once, in `../src/types/data.ts`. This file used to describe it a second
 * time under its own names on the grounds that it was stating the *build*
 * contract rather than the runtime one — but a single file read by both sides
 * has a single shape, and the two copies had drifted on which fields were
 * optional. What is genuinely build-only is everything below: the blog index
 * the build joins in, and the JSON-LD / web-manifest / head-tag documents the
 * build *writes*. Nothing at runtime produces those, so they stay here.
 *
 * The import goes build → app and never back: a type-only relative import,
 * erased on compile, so no build code can reach the browser bundle. Data
 * shapes not re-exported here are imported from `../src/types/data.ts`
 * directly.
 */

import type { PortfolioData, SEOConfig, SkillGroups } from '../src/types/data.ts';

export type { ShowcaseProject } from '../src/types/data.ts';

/* ------------------------------------------------------------------ *
 * The content only the build has: the blog index, and the view of
 * data.json it is joined onto
 * ------------------------------------------------------------------ */

/** One row on the contact card: what it is, where it goes, what to call it. */
export interface CardLink {
  /** Row label, e.g. `LinkedIn`. */
  text: string;
  /** Href, straight out of data.json. */
  url: string;
  /** The destination as printed under the label, e.g. `github.com/MarcusCJH`. */
  value: string;
}

export interface BlogLink {
  text: string;
  url: string;
}

export interface BlogPost {
  /** URL slug: `/blog/<id>/`. Stable, so the index carries it rather than deriving it. */
  id: string;
  title: string;
  /** Publication date as `YYYY-MM-DD`. */
  date: string;
  /**
   * The post's opening prose, one string per paragraph. The first paragraph
   * doubles as the card blurb on the index, and the joined text as the meta
   * description, so the first sentence has to stand on its own.
   */
  intro: string[];
  tags?: string[];
  readingMinutes?: number;
  /** Where the full piece is published (Dev.to, Medium). */
  links?: BlogLink[];
}

/**
 * Everything a generator reads: data.json plus the post list joined onto it
 * by `loadSiteData`.
 *
 * The narrowings are not tidying. `seo` and `skills` are optional at runtime
 * because every reader in the browser guards for them and keeps rendering
 * without them; the build reads the file off disk and its generators index
 * straight into both, so requiring them here is what makes those reads safe
 * rather than optional-chained guesswork — a build that silently emitted
 * empty metadata would be worse than one that stops. `blog` is not in
 * data.json at all — see `BLOG_CONTENT_DIR` in
 * `site-data.ts` for why the posts are kept out of it — so it exists only on
 * this build-side view.
 */
export interface SiteData extends PortfolioData {
  seo: SEOConfig;
  skills: SkillGroups;
  blog: BlogPost[];
}

/* ------------------------------------------------------------------ *
 * Web app manifest
 * ------------------------------------------------------------------ */

export interface WebManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose: string;
}

export interface WebManifest {
  name: string;
  short_name: string;
  description: string;
  start_url: string;
  display: string;
  background_color: string;
  theme_color: string;
  icons: WebManifestIcon[];
}

/* ------------------------------------------------------------------ *
 * JSON-LD documents
 * ------------------------------------------------------------------ */

export interface JsonLdRef {
  '@id': string;
}

export interface OrganizationSchema {
  '@type': 'Organization';
  name: string;
}

export interface EducationalOrganizationSchema {
  '@type': 'EducationalOrganization';
  name: string;
}

export interface CredentialSchema {
  '@type': 'EducationalOccupationalCredential';
  name: string;
  credentialCategory: string;
  recognizedBy: OrganizationSchema;
}

export interface PersonSchema {
  '@context': string;
  '@type': 'Person';
  '@id': string;
  name: string;
  alternateName: string;
  url: string;
  email?: string;
  jobTitle?: string;
  description?: string;
  worksFor?: OrganizationSchema;
  alumniOf: EducationalOrganizationSchema[];
  hasCredential: CredentialSchema[];
  knowsAbout: string[];
  sameAs: string[];
}

export interface WebsiteSchema {
  '@context': string;
  '@type': 'WebSite';
  '@id': string;
  name: string;
  url: string;
  description: string;
  author: JsonLdRef;
}

export interface ProfilePageSchema {
  '@context': string;
  '@type': 'ProfilePage';
  '@id': string;
  url: string;
  name: string;
  description: string;
  dateModified: string;
  mainEntity: PersonStubSchema;
  isPartOf: JsonLdRef;
}

export type ProjectSchemaType = 'CreativeWork' | 'SoftwareApplication';

export interface ProjectListItemSchema {
  '@type': ProjectSchemaType;
  name: string;
  description?: string;
  applicationCategory?: string;
  operatingSystem?: string;
  keywords?: string;
  url: string;
  mainEntityOfPage: string;
  image?: string;
  author: JsonLdRef;
}

export interface ListItemSchema {
  '@type': 'ListItem';
  position: number;
  item: ProjectListItemSchema;
}

export interface ItemListSchema {
  '@context': string;
  '@type': 'ItemList';
  '@id': string;
  name: string;
  description: string;
  itemListElement: ListItemSchema[];
}

export interface BreadcrumbItemSchema {
  '@type': 'ListItem';
  position: number;
  name: string;
  item: string;
}

/** A breadcrumb trail before it is numbered: the pages, in order. */
export type BreadcrumbTrail = { name: string; item: string }[];

export interface BreadcrumbListSchema {
  '@type': 'BreadcrumbList';
  itemListElement: BreadcrumbItemSchema[];
}

/** Minimal `Person` reference embedded in a page-level entity. */
export interface PersonStubSchema {
  '@type': 'Person';
  '@id': string;
  name: string;
}

export interface ProjectEntitySchema {
  '@type': ProjectSchemaType;
  '@id': string;
  name: string;
  description: string;
  url: string;
  mainEntityOfPage: string;
  image?: string;
  keywords?: string[];
  applicationCategory?: string;
  operatingSystem?: string;
  dateModified: string;
  creator: PersonStubSchema;
}

/**
 * JSON-LD for a generated page: breadcrumbs plus the single entity the page
 * is about. Shared by the project pages and the blog pages.
 */
export interface PageGraphSchema<Entity> {
  '@context': string;
  '@graph': [BreadcrumbListSchema, Entity];
}

export type ProjectPageSchema = PageGraphSchema<ProjectEntitySchema>;

/** The `/card/` page: a contact page about the site owner. */
export interface ContactPageEntitySchema {
  '@type': 'ContactPage';
  '@id': string;
  name: string;
  description: string;
  url: string;
  mainEntityOfPage: string;
  about: PersonStubSchema;
}

export type CardPageSchema = PageGraphSchema<ContactPageEntitySchema>;

export interface BlogPostingSchema {
  '@type': 'BlogPosting';
  '@id': string;
  headline: string;
  description: string;
  url: string;
  mainEntityOfPage: string;
  datePublished: string;
  dateModified: string;
  keywords?: string[];
  /** The syndicated copies of this post, declared as the same work. */
  sameAs?: string[];
  author: PersonStubSchema;
  isPartOf: JsonLdRef;
}

export interface BlogPostListItemSchema {
  '@type': 'BlogPosting';
  headline: string;
  description: string;
  url: string;
  mainEntityOfPage: string;
  datePublished: string;
  keywords?: string[];
  author: JsonLdRef;
}

export interface BlogSchema {
  '@type': 'Blog';
  '@id': string;
  name: string;
  description: string;
  url: string;
  author: JsonLdRef;
  blogPost: BlogPostListItemSchema[];
}

/** The `Blog` as a standalone JSON-LD document in the home page head. */
export interface BlogDocumentSchema extends BlogSchema {
  '@context': string;
}

export type BlogPostPageSchema = PageGraphSchema<BlogPostingSchema>;

export type BlogIndexPageSchema = PageGraphSchema<BlogSchema>;

/* ------------------------------------------------------------------ *
 * Head tags
 * ------------------------------------------------------------------ */

/**
 * Structural subset of Vite's `HtmlTagDescriptor`, declared here so the head
 * tag builder stays free of any `vite` import and remains unit-testable.
 */
export interface HeadTag {
  tag: string;
  attrs?: Record<string, string>;
  children?: string;
  injectTo: 'head' | 'head-prepend';
}
