import { escapeXml } from '../lib/escape.ts';
import { absoluteUrl } from '../lib/urls.ts';
import { orderedPosts } from '../lib/blog.ts';
import { BLOG_PATH, postUrl, projectUrl, siteContext } from '../lib/site.ts';
import type { SiteData } from '../types.ts';

/**
 * One `<url>` entry.
 *
 * @param lastModified `YYYY-MM-DD` stamp.
 * @param imageLoc Absolute image URL to attach, when the page has one.
 */
function urlEntry(loc: string, lastModified: string, imageLoc = ''): string {
  const image = imageLoc
    ? `\n        <image:image>\n            <image:loc>${escapeXml(imageLoc)}</image:loc>\n        </image:image>`
    : '';
  return `    <url>
        <loc>${escapeXml(loc)}</loc>
        <lastmod>${lastModified}</lastmod>${image}
    </url>`;
}

/**
 * Build `sitemap.xml`: the home page, one entry per showcase project with its
 * preview image, then the blog index and one entry per post.
 *
 * @param lastModified `YYYY-MM-DD` stamp used for every `<lastmod>`.
 */
export function buildSitemap(data: SiteData, lastModified: string): string {
  const { baseUrl } = siteContext(data);
  const entries = [
    urlEntry(
      `${baseUrl}/`,
      lastModified,
      data.seo.defaults?.image ? absoluteUrl(data.seo.defaults.image, baseUrl) : ''
    ),
    ...data.showcase.map(project =>
      urlEntry(
        projectUrl(baseUrl, project.id),
        lastModified,
        project.backgroundImage ? absoluteUrl(project.backgroundImage, baseUrl) : ''
      )
    ),
    urlEntry(`${baseUrl}${BLOG_PATH}`, lastModified),
    // A post's own publication date is the honest `lastmod`: unlike the
    // generated pages, its content does not change when data.json does.
    ...orderedPosts(data).map(post => urlEntry(postUrl(baseUrl, post.id), post.date)),
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${entries.join('\n')}
</urlset>`;
}
