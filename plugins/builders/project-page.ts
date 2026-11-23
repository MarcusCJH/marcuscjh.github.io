import { escapeHtml } from '../lib/escape.ts';
import { renderStandalonePage } from './page-shell.ts';
import { truncateDescription } from '../lib/text.ts';
import { absoluteUrl, rootAssetPath } from '../lib/urls.ts';
import { projectPath, projectUrl, siteContext } from '../lib/site.ts';
import { breadcrumbList, personStub, projectSchemaType, softwareFields } from './schema.ts';
import { counter, linkList, paginationNav, pillList } from './parts.ts';
import type {
  ProjectEntitySchema,
  ProjectPageSchema,
  ProjectSchemaType,
  ShowcaseProject,
  SiteData,
} from '../types.ts';

export interface ProjectPageOptions {
  /** Full site data (needed for author details and adjacent-project links). */
  data: SiteData;
  /** The project this page describes. */
  project: ShowcaseProject;
  /** Index of the project inside `data.showcase`. */
  projectIndex: number;
  /** Href of the stylesheet to link (hashed asset in build, source file in dev). */
  cssHref: string;
  /** ISO timestamp of the last data.json change. */
  dataModifiedIso: string;
}

interface ProjectPageSchemaInput {
  project: ShowcaseProject;
  authorName: string;
  baseUrl: string;
  canonicalUrl: string;
  fullTitle: string;
  description: string;
  imageUrl: string;
  schemaType: ProjectSchemaType;
  dataModifiedIso: string;
}

/** JSON-LD `@graph` (breadcrumbs + the project entity) for one project page. */
export function buildProjectPageSchema(options: ProjectPageSchemaInput): ProjectPageSchema {
  const { project, authorName, baseUrl, canonicalUrl, schemaType } = options;
  const entity: ProjectEntitySchema = {
    '@type': schemaType,
    '@id': `${canonicalUrl}#project`,
    name: options.fullTitle,
    description: options.description,
    url: canonicalUrl,
    mainEntityOfPage: canonicalUrl,
    ...(options.imageUrl ? { image: options.imageUrl } : {}),
    ...(project.technologies?.length ? { keywords: project.technologies } : {}),
    ...softwareFields(project.id),
    dateModified: options.dataModifiedIso,
    creator: personStub(baseUrl, authorName),
  };

  return {
    '@context': 'https://schema.org',
    '@graph': [
      breadcrumbList([
        { name: `${authorName} portfolio`, item: `${baseUrl}/` },
        { name: project.title, item: canonicalUrl },
      ]),
      entity,
    ],
  };
}

/** Render the standalone, prerendered case-study page for one project. */
export function renderProjectPage(options: ProjectPageOptions): string {
  const { data, project, projectIndex, cssHref, dataModifiedIso } = options;
  const { showcase, config } = data;
  const site = siteContext(data);
  const canonicalUrl = projectUrl(site.baseUrl, project.id);
  const fullTitle = project.modalContent?.title || project.title;
  const description =
    project.modalContent?.description || `${project.title} by ${site.authorName}.`;
  const imagePath = project.modalContent?.image || project.backgroundImage || '';
  const imageUrl = imagePath ? absoluteUrl(imagePath, site.baseUrl) : site.socialImage;
  const modifiedDate = dataModifiedIso.split('T')[0];

  const subtitle =
    fullTitle !== project.title
      ? `<p class="case-study-subtitle">${escapeHtml(fullTitle)}</p>`
      : '';
  const mediaMarkup = imagePath
    ? `<figure class="case-study-figure">
        <img src="${escapeHtml(rootAssetPath(imagePath))}" alt="${escapeHtml(project.title)} project interface" decoding="async" fetchpriority="high">
        <figcaption>${escapeHtml(project.title)} project preview</figcaption>
      </figure>`
    : '';
  const videoMarkup = project.modalContent?.video
    ? `<div class="case-study-video-wrap">
        <video class="case-study-video" controls preload="metadata">
          <source src="${escapeHtml(project.modalContent.video.src)}" type="${escapeHtml(project.modalContent.video.type)}">
          Your browser does not support embedded video.
        </video>
      </div>`
    : '';
  // `projectIndex` is `project`'s own position in `showcase`, so both
  // wrap-around indexes are in range; with a single project they are it.
  const neighbours = [
    { label: 'Previous project', at: projectIndex - 1 + showcase.length },
    { label: 'Next project', at: projectIndex + 1 },
  ].map(({ label, at }) => {
    const target = showcase[at % showcase.length] ?? project;
    return { href: projectPath(target.id), label, title: target.title };
  });

  return renderStandalonePage({
    ...site,
    bodyClass: 'case-study-page',
    pageTitle: `${project.title} | ${site.authorName} Project`,
    description: truncateDescription(description),
    canonicalUrl,
    ogType: 'article',
    cssHref,
    imageUrl,
    imageAlt: `${project.title} project preview`,
    jsonLd: buildProjectPageSchema({
      project,
      authorName: site.authorName,
      baseUrl: site.baseUrl,
      canonicalUrl,
      fullTitle,
      description,
      imageUrl,
      schemaType: projectSchemaType(project.id),
      dataModifiedIso,
    }),
    skipLinkText: 'Skip to project',
    brandLabel: `${site.authorName} portfolio home`,
    backHref: '/#showcase-section',
    backText: 'All projects',
    main: `<article>
        <header class="case-study-hero shell">
          <p class="case-study-eyebrow">Project case study <span>${counter(projectIndex, showcase.length)}</span></p>
          <h1>${escapeHtml(project.title)}</h1>
          ${subtitle}
          <p class="case-study-lead">${escapeHtml(description)}</p>
          ${pillList({
            items: project.technologies ?? [],
            className: 'case-study-tech',
            label: 'Technologies used',
          })}
          <p class="case-study-updated">Updated <time datetime="${modifiedDate}">${modifiedDate}</time></p>
        </header>
        <div class="case-study-media shell">
          ${mediaMarkup}
          ${videoMarkup}
        </div>
        <section class="case-study-details shell" aria-labelledby="project-links-title">
          <div>
            <p class="case-study-label">Built by</p>
            <p>${escapeHtml(site.authorName)}</p>
            <p class="case-study-role">${escapeHtml(config.title)}</p>
          </div>
          <div>
            <h2 id="project-links-title">Explore the project</h2>
            <div class="case-study-links">${linkList({
              links: project.modalContent?.links ?? [],
              className: 'case-study-link',
              baseUrl: site.baseUrl,
              prefix: project.title,
              empty: 'This project does not currently have a public link.',
            })}</div>
          </div>
        </section>
        ${paginationNav({
          className: 'case-study-pagination',
          label: 'Adjacent projects',
          links: neighbours,
        })}
      </article>`,
  });
}
