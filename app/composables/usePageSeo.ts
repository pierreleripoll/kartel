import { joinURL, withoutTrailingSlash, withTrailingSlash } from 'ufo'
import type { ContentImage } from '~~/kit/schemas'

// The size a social network shows best. A landscape picture is cut to it. A
// portrait poster keeps its shape: a cut would remove the half of it.
const SHARE_WIDTH = 1200
const SHARE_HEIGHT = 630

/**
 * The head of a page for Google and for a share on a social network: title,
 * description, canonical URL, and a share picture (a JPEG made by the build).
 * With no `image`, the share picture is `site.shareImage` of nuxt.config.ts.
 * With neither, the page has no share picture (scripts/check-seo.mjs fails).
 */
export function usePageSeo(page: { title: string, description?: string, image?: ContentImage }) {
  const site = useSiteConfig()
  const route = useRoute()

  // Cloudflare drops the "/" at the end of a page URL (wrangler.jsonc), so the
  // canonical URL has none, but for the home page.
  const url = route.path === '/'
    ? withTrailingSlash(site.url)
    : withoutTrailingSlash(joinURL(site.url, route.path))

  const image = page.image ?? (site.shareImage as ContentImage | undefined)
  const share = image ? shareImage(image, site.url) : undefined

  useHead({ link: [{ rel: 'canonical', href: url }] })
  useSeoMeta({
    title: page.title,
    description: page.description,
    ogTitle: page.title,
    ogDescription: page.description,
    ogUrl: url,
    ogImage: share?.url,
    ogImageWidth: share?.width,
    ogImageHeight: share?.height,
    ogImageAlt: share?.alt,
    twitterCard: 'summary_large_image',
  })

  // For the JSON-LD of the page.
  return { url, image: share?.url }
}

function shareImage(image: ContentImage, siteUrl: string) {
  const img = useImage()
  const source = resolveImageSrc(image.src)
  const meta = useImageMeta(image.src)
  // An external URL or an SVG: no JPEG can be made, use the file as it is.
  if (!meta || /\.svg$/i.test(source)) {
    return { url: new URL(source, siteUrl).href, alt: image.alt, width: undefined, height: undefined }
  }
  const width = Math.min(meta.width, SHARE_WIDTH)
  const portrait = meta.height > meta.width
  const height = portrait
    ? Math.round(width * meta.height / meta.width)
    : Math.min(meta.height, Math.round(width * SHARE_HEIGHT / SHARE_WIDTH))
  // The cast: see LightboxItem.vue, useImage() accepts no modifiers type here.
  const path = img(source, { width, height, quality: 80, format: 'jpg' } as never)
  return { url: new URL(path, siteUrl).href, alt: image.alt, width, height }
}
