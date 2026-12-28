# How the kit works

The kit is the code that all the sites share: images, content checks, admin
page, build rules. It lives in the site itself, in the normal Nuxt folders, so
Nuxt loads it with no line in the config. A site can change every file.

## The kit files

| file | what |
|---|---|
| `nuxt.config.ts` | The rules of the build, after the values of the site (`site`, `app.head`, `css`). |
| `app/components/ThumbhashImage.vue` | Image with a placeholder, see below. |
| `app/components/LightboxGallery.vue`, `LightboxItem.vue` | Images full screen. |
| `app/components/content/ProseImg.vue` | Images of the Markdown body. |
| `app/components/content/YoutubeLite.vue` | YouTube video loaded at the click. |
| `app/composables/useImageMeta.ts` | Size and thumbhash of an image, from the manifest. |
| `app/composables/usePageSeo.ts` | Title, description, canonical URL and share picture of a page. |
| `app/composables/useJsonLd.ts` | schema.org data (JSON-LD) in the head. |
| `app/composables/useToday.ts` | The day in Switzerland, fixed at build time. |
| `app/providers/static-ipx.ts` | Writes the image URLs. |
| `modules/image-meta.ts` | Makes the image manifest at each build. |
| `modules/ipx-cache.ts` | Keeps the derived images in `.ipx-cache/`. |
| `modules/french-spaces.ts` | No-break space before `; : ! ?` in the content. |
| `server/routes/_img/[...path].ts` | Answers an image URL. |
| `server/plugins/prerender-images.ts` | Tells the prerender to make the images of each page. |
| `kit/image-url.ts` | The format of the image URL, and the path of an image in the cache. |
| `kit/schemas.ts` | `imageSchema`, for the content schemas. |
| `kit/validate-content.ts` | `defineValidateContent`, the build fails on bad content. |
| `scripts/check-build.mjs` | Checks the pages after the build. |
| `scripts/check-seo.mjs` | Checks the head of each page after the build. |
| `scripts/resize-images.mjs` | Makes big images smaller. |
| `public/admin/index.html`, `aide.html`, `kit.js` | The admin page, the YouTube button and the live preview of the CMS. |
| `app/plugins/cms-preview.client.ts`, `app/cms-preview/runtime.ts` | The live preview, page side. |
| `public/_headers` | HTTP headers of Cloudflare: cache, no index on `workers.dev`. |
| `.github/workflows/deploy.yml` | Build and deploy. |

The other files are the site: `app/app.vue`, `app/app.config.ts`, `app/pages/`, `app/assets/css/`,
`content/`, `content.config.ts`, `content.schemas.ts`,
`modules/validate-content.ts`, `public/admin/config.yml`, `public/admin/site.js`, `public/uploads/`,
`wrangler.jsonc`.

`site-kit.json` has the site-kit commit of the last sync. See
`docs/sync-site.md` in site-kit.

## Images

### The manifest

`modules/image-meta.ts` reads each image file in `public/uploads` at build
time and writes a manifest:

```js
{ "/uploads/photo.jpg": { width: 1800, height: 1200, thumbhash: "XygG..." } }
```

- The content only has the path of the image (`src`). No `width`, `height` or
  `thumbhash` in the frontmatter, and no such field in the CMS config.
- A replaced image is measured again, because the cache key is the hash of the
  file. The cache is `node_modules/.cache/site-kit/image-meta.json`.
- In dev, a new or changed file updates the manifest.
- To scan other folders: `imageMeta: { dirs: ['uploads', 'logos'] }` in
  `nuxt.config.ts` (paths in `public/`).
- An image that sharp can't read stops the build.

### `<ThumbhashImage>`

```vue
<ThumbhashImage :image="{ src, alt, caption }" sizes="sm:100vw md:600px" priority />
<ThumbhashImage src="/uploads/photo.jpg" alt="..." />
```

| prop | what |
|---|---|
| `image` or `src` | An image entry of the content, or the path alone. |
| `alt` | Wins over `image.alt` and `image.caption`. |
| `sizes` | Width of the image on the page, per screen. `sm:100vw md:600px` is full width under 640 px, then 600 px. |
| `densities` | `x1 x2` by default. `x1` halves the build work. |
| `priority` | For the first image of the page: loaded at once. The others are lazy. |
| `aspectRatio` | Forces the ratio of the box. |
| `placeholder` | `false` for a logo or a picture with a transparent background: the blurred placeholder would show around it. |

Rules:

- The root of the component is a `<span>` shown as a block, so an image in a
  Markdown paragraph is valid HTML. Don't change it to a `<div>`.
- The component fills its parent (`width: 100%; height: 100%`) and keeps the
  photo whole and centered. Give the parent a height for a fixed box. With no
  height, the ratio of the photo gives the height.
- Never write a `vw` size with no screen (`sizes="100vw"`). `@nuxt/image` then
  makes 1 px images. Write `sm:100vw ...`.
- A path with no folder (`photo.jpg`) means `/uploads/photo.jpg`.
- A local image that is not in the manifest is a missing file. The build
  stops, and the log names the image and the page.
- An SVG, a `blob:` URL (CMS preview) or an external URL is shown as it is,
  with no derived images.

Images written in the Markdown body go through the same component
(`app/components/content/ProseImg.vue`).

### Lightbox

```vue
<LightboxGallery>
  <LightboxItem v-for="image in images" :key="image.src" :image="image">
    <ThumbhashImage :image="image" />
  </LightboxItem>
</LightboxGallery>
```

A click on an item opens the image full screen (PhotoSwipe), with the arrows,
the zoom and the swipe on a phone.

- The open image is a WebP made by the build, 2000 px wide at most
  (`maxWidth` prop of `LightboxItem`). Never the original file.
- The text under the open image is the `caption` and the `credit` of the
  image, or the `caption` prop.
- `LightboxGallery` takes an `options` prop for the options of PhotoSwipe.
  The layout of the gallery is the job of the site (`class` on the gallery).
- An image with no known size (SVG, external URL) is shown with no link.
- The link has a name for a screen reader: the `label` prop, else the `alt`
  or the `caption` of the image, else `lightbox.label` in `app/app.config.ts`
  (a text in the language of the site, "Agrandir la photo" in the demo).
- PhotoSwipe is loaded at the first click, not with the page.

### YouTube

```md
::youtube-lite{id="aqz-KE-bpKQ" title="Le titre de la vidéo"}
::
```

Works in a Markdown body and in a Vue file (`<YoutubeLite id="..." />`). The
page only loads the poster image. The player comes at the click, from
`youtube-nocookie.com`.

In the CMS, the editor adds a video with « Insérer », then « Vidéo YouTube »
(in `public/admin/kit.js`). It takes the address of the video.

### Derived images

With the default provider (`staticIpx`), sharp makes the WebP files at
prerender time. They are static files in production. The URL is:

```
/_img/f_webp~q_80~s_800x533/uploads/photo.jpg.webp
```

It is the IPX URL with two changes, both for Cloudflare static assets:

- `~` between the modifiers. Cloudflare answers a path with `&` or `,` with a
  redirect to its encoded form first, so each image costs one more request.
- The format at the end. Cloudflare takes the type from the extension, and
  `photo.jpg` with WebP inside is sent as `image/jpeg`.

The pieces:

| file | what |
|---|---|
| `kit/image-url.ts` | The format of the URL, and the path of an image in the cache. |
| `app/providers/static-ipx.ts` | Writes the URLs (a provider of `@nuxt/image`). |
| `server/routes/_img/[...path].ts` | Answers a URL: from the cache, else from IPX. |
| `server/plugins/prerender-images.ts` | At prerender, tells Nitro to generate the images of each page. |
| `modules/ipx-cache.ts` | Keeps each generated image in `.ipx-cache/`. |

The cache key has the hash of the source file, so a replaced image is made
again. The deploy workflow keeps `.ipx-cache/` between the runs.

`NUXT_IMAGE_PROVIDER=cloudflare` makes `/cdn-cgi/image/` URLs, resized by
Cloudflare on demand. The zone must have Images > Transformations on.

### Upload

The CMS config resizes photos at upload (2400 px, WebP) and cleans the file
names. For images added by hand, run `pnpm resize-images` (default:
`public/uploads`, 2400 px). Other folder or size:
`pnpm resize-images public/logos 1200`.

## Dates

`useToday()` gives the day in Switzerland, as `"2026-11-23"`. The value is
fixed at build time and sent with the page (`useState`), so the server HTML
and the browser agree on what is past. With `new Date()` in a page, a date
can be past in the browser and coming in the HTML: Vue then warns about a
hydration mismatch.

```ts
const today = useToday()
const coming = computed(() => dates.filter(date => date.slice(0, 10) >= today.value))
```

`todayInSwitzerland(now)` gives the same text for any `Date`.

The day is the day of the build. For a site with an agenda, turn on the
`schedule` block of `.github/workflows/deploy.yml`: the site is built
again each night.

## French spaces

`modules/french-spaces.ts` puts a no-break space (U+00A0) before `; : ! ? »`
and after `«`, so the sign never starts a new line. The editors type a
normal space. It works at build time on every text of the content: the
frontmatter and the Markdown body. Code in the body does not change.

It is on for all the content. In `nuxt.config.ts`:

```ts
frenchSpaces: { enabled: false },  // a site that is not in French
frenchSpaces: { dirs: ['fr'] },    // only content/fr, for a site with two languages
```

`frenchSpaces: false` does not work: Nuxt ignores it for a module of
`modules/`. Nuxt Content keeps the parsed files in `.data/`. After a change
of the option, remove `.data/`.

## Content checks

Nuxt Content only skips a file that does not match its schema. To stop the
build, the site has `modules/validate-content.ts`:

```ts
import { defineValidateContent } from '../kit/validate-content'
import { schemas } from '../content.schemas'

export default defineValidateContent(schemas)
```

`schemas` is `{ <collection name>: <Zod schema> }`. A second argument can
check rules that a schema can't say. It gets `{ collection, file, content }`
and returns the problem as text.

`imageSchema` (`src`, `alt`, `caption`, `credit`) is in `kit/schemas.ts`.

After the build, `scripts/check-build.mjs` checks that the pages exist, are not
empty, and have a given text. `scripts/check-seo.mjs` checks the head of each
page (see [SEO](#seo)). The pages are in the `generate` script of
`package.json`:

```json
"generate": "nuxt generate && node scripts/check-build.mjs / /agenda \"/agenda:<li\""
```

## SEO

### `usePageSeo`

```ts
const seo = usePageSeo({ title, description, image })
```

Call it in each page. It sets the title, the description, the canonical URL,
the `og:*` tags and `twitter:card`. `image` is an image entry of the content
(`{ src, alt }`). It returns `{ url, image }`, the canonical URL and the URL
of the share picture, for the JSON-LD.

- The canonical URL comes from `site.url` in `nuxt.config.ts`. It has no `/`
  at the end, but for the home page (`drop-trailing-slash` in
  `wrangler.jsonc`).
- The share picture is a JPEG made by the build, 1200x630 at most. A
  landscape picture is cut to 1200x630. A portrait picture keeps its shape.
  An SVG or an external URL is used as it is.
- With no `image`, the share picture is `site.shareImage` in
  `nuxt.config.ts`:

  ```ts
  site: {
    url: 'https://example.com',
    name: 'Site kit',
    shareImage: { src: '/uploads/photo.jpg', alt: '...' },
  },
  ```

- With no `description` in the frontmatter, Nuxt Content takes the first
  paragraph of the body. So a page with text always has a description. Write
  one in the CMS when the first paragraph is not good for Google.

### `useJsonLd`

```ts
useJsonLd([{ '@context': 'https://schema.org', '@type': 'WebSite', name, url: seo.url }])
useJsonLd(() => (event.value ? [eventSchema(event.value)] : []))
```

Takes a list of objects, or a function that returns it. Each object is one
`<script type="application/ld+json">`. The objects are the job of the site
(`app/utils/` for example). The kit only writes them.

### The check after the build

`scripts/check-seo.mjs` runs at the end of the `generate` script:

```json
"generate": "nuxt generate && node scripts/check-build.mjs / && node scripts/check-seo.mjs \"/:MusicGroup\" /amis"
```

Each argument is a page that must be in the sitemap. `<path>:<type>` also
says that the page must have a JSON-LD object of this `@type`.

The build fails, with the list of problems, when:

- `sitemap.xml` has a URL that is not on `site.url`, or has `/admin`, or
  misses a page of the arguments, or misses a built page (but `/admin` and a
  page with `noindex`).
- `robots.txt` has no `Disallow: /admin`, or no `Sitemap:` line with the
  site URL.
- A page of the sitemap has no title, no description, a wrong canonical URL,
  no `og:image`, an `og:image` that is not a file of the build, not one `h1`,
  an `img` with no `alt` (an empty `alt` is fine), or JSON-LD that does not
  parse.

The site URL is `site.url` in `nuxt.config.ts`, or `NUXT_SITE_URL` when it is
set, as in the build.

## Admin

| file | what | a site changes it? |
|---|---|---|
| `public/admin/index.html` | Loads Sveltia CMS at a pinned version, and the help button. | Rarely. The Sveltia version comes with the sync. |
| `public/admin/kit.js` | The YouTube button and `kitPreview`. Loaded before `site.js`. | Never. It comes with the sync. |
| `public/admin/site.js` | Calls `kitPreview`. Also for custom fields. | Always: the names of the previews. |
| `public/admin/aide.html` | Base help page for the editors, in French. | When the site has its own things to explain. |
| `public/admin/config.yml` | The collections and fields of the CMS. | Always. |

To change the Sveltia version: `public/admin/index.html`, one line.

Each collection and each file of `config.yml` has a `preview_path`: the
address of its page on the site. The CMS then shows a link to the page, and
the link editor of the text proposes the pages of the site.

### Live preview

The preview pane of the CMS shows the real page of the site, and it changes
while the editor types. Sveltia has no such preview yet (issue
sveltia/sveltia-cms#169), so the kit does it:

1. `kitPreview` in `public/admin/kit.js` puts the page in an iframe, with
   `?preview` in the URL. It sends the form to the page with `postMessage`.
2. In the page, `app/plugins/cms-preview.client.ts` loads
   `app/cms-preview/runtime.ts`, only in this iframe. A visitor loads the
   plugin (a few lines) and nothing more.
3. The runtime finds, in the data of the page (`useAsyncData`), the item of
   the same file. It puts the form in its place. The Markdown body is read
   with `@nuxtjs/mdc`, as in the build. The page draws itself again.

In `public/admin/site.js`, give the names of the previews:

```js
kitPreview('projets', 'index')
```

A name is the name of a folder collection, or the name of a file in a files
collection (`config.yml`). A page that is not in the list keeps the default
preview of Sveltia.

- A new entry shows on the page of the first entry of the collection. If the
  collection is empty, the pane says that the preview comes after the first
  save.
- A new image shows from the memory of the browser. An image of the build
  keeps its normal URL.
- A click on an element with `data-key-path="title"` in the page selects the
  field `title` in the form. For a list: `data-key-path="images.0"`.

The limits:

- A page that sorts or filters the data after the query shows the build for
  that part. Example: a new `order` does not sort the home list again.
- The transforms of `content.schemas.ts` do not run on the preview data.
- An image replaced under the same name shows the old file until the build.
- `@nuxtjs/mdc` must be a direct dependency of the site. After you add it,
  restart `pnpm dev`: the dev server needs it to prepare the Markdown parser.

## Config defaults

In `nuxt.config.ts`: prerender with `crawlLinks` and `failOnError: true`, no
sourcemaps, strict TypeScript, WebP at quality 80, `robots.txt` without
`/admin`, a sitemap, `node:sqlite` for Nuxt Content.

The dev server listens on this machine only. To open the site on a phone, run
`pnpm dev --host`: it is then open to all the network.

In `public/_headers` (read by Cloudflare, not by Nuxt):

- The files of `/_nuxt/` have a hash in their name: the browser keeps them one
  year. Add the same rule for other files that never change (fonts).
- The `workers.dev` address sends `X-Robots-Tag: noindex`, so search engines
  only show the real domain.

Do not set `image.densities` in the config: Nuxt adds the array to the default
one, it does not replace it. Use the `densities` prop.

## Not in the kit yet

- Login without a GitHub account, on by default. The steps with Sveltia CMS
  Additions are in [new-site.md](new-site.md), tested on one site.
- Markdown in frontmatter fields rendered on the server (from mariaclaracastioni).
- Sitemap with image entries.
