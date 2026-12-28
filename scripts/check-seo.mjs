#!/usr/bin/env node
// Checks the built site for Google, for a share and for a screen reader.
// Runs after `nuxt generate` (see the "generate" script). It reads
// .output/public and stops the build with the list of problems.
//
//   check-seo [<path>[:<JSON-LD type>]] ...
//   check-seo "/:MusicGroup" /amis "/concerts/prodiges:MusicEvent"
//
// - sitemap.xml: every URL is on the site domain, no /admin, has each <path>
//   of the arguments, and has each built page (but /admin and a noindex page).
// - robots.txt: has "Disallow: /admin" and the "Sitemap:" line of the site.
// - each page of the sitemap: a title, a description, the right canonical URL
//   (usePageSeo), an og:image that is a file of the build, one h1, an alt on
//   every img, and JSON-LD that parses.
// - <path>:<type>: the page has a JSON-LD block of this @type.
//
// The site URL is `site.url` of nuxt.config.ts, or NUXT_SITE_URL as in the build.
import fs from 'node:fs'
import path from 'node:path'
import { loadNuxtConfig } from '@nuxt/kit'

const out = path.resolve('.output/public')
const problems = []

const siteUrl = process.env.NUXT_SITE_URL || (await loadNuxtConfig({ cwd: process.cwd() })).site?.url
if (!siteUrl) {
  console.error('SEO check failed: no site.url in nuxt.config.ts.')
  process.exit(1)
}
const SITE = siteUrl.replace(/\/+$/, '')

const checks = process.argv.slice(2).map((arg) => {
  const colon = arg.indexOf(':')
  return colon < 0 ? { page: arg } : { page: arg.slice(0, colon), type: arg.slice(colon + 1) }
})

function read(file) {
  const full = path.join(out, file)
  if (!fs.existsSync(full)) {
    console.error(`SEO check failed: ${file} is not in .output/public.`)
    process.exit(1)
  }
  return fs.readFileSync(full, 'utf8')
}

/** "/" for index.html, "/projets/exemple" for projets/exemple/index.html. */
function pageOf(file) {
  const dir = path.dirname(file).split(path.sep).join('/')
  return dir === '.' ? '/' : `/${dir}`
}

function fileOf(page) {
  return page === '/' ? 'index.html' : path.join(decodeURIComponent(page), 'index.html')
}

function attribute(tag, name) {
  return tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1]?.replace(/&amp;/g, '&')
}

function meta(html, key) {
  const tag = html.match(new RegExp(`<meta[^>]*(?:name|property)="${key}"[^>]*>`))?.[0]
  return tag ? attribute(tag, 'content') : undefined
}

// --- sitemap.xml and robots.txt ---

const sitemap = read('sitemap.xml')
const urls = [...sitemap.matchAll(/<url>\s*<loc>([^<]+)<\/loc>/g)].map(match => match[1])
const pages = urls.map(url => url.slice(SITE.length) || '/')

for (const url of urls) {
  if (url !== SITE && !url.startsWith(`${SITE}/`)) problems.push(`sitemap.xml: ${url} is not on ${SITE}`)
}
if (pages.some(page => page.startsWith('/admin'))) problems.push('sitemap.xml: has /admin')
for (const { page } of checks) {
  if (!pages.includes(page)) problems.push(`sitemap.xml: ${page} is missing`)
}

// Each built page must be in the sitemap, but the admin and a noindex page.
const decoded = new Set(pages.map(page => decodeURIComponent(page)))
const built = fs.readdirSync(out, { recursive: true })
  .filter(file => path.basename(file) === 'index.html')
  .filter(file => !file.split(path.sep).includes('admin'))
for (const file of built) {
  const page = pageOf(file)
  if (decoded.has(page)) continue
  const robots = meta(fs.readFileSync(path.join(out, file), 'utf8'), 'robots')
  if (!robots?.includes('noindex')) problems.push(`sitemap.xml: ${page} is built but not in the sitemap`)
}

const robots = read('robots.txt')
if (!/^Disallow: \/admin$/m.test(robots)) problems.push('robots.txt: no "Disallow: /admin"')
if (!robots.includes(`Sitemap: ${SITE}/sitemap.xml`)) problems.push(`robots.txt: no "Sitemap: ${SITE}/sitemap.xml"`)

// --- each page ---

/** The @type values of a JSON-LD block: one object, a list, or a @graph. */
function typesOf(data) {
  const items = Array.isArray(data) ? data : [data, ...(data?.['@graph'] ?? [])]
  return items.flatMap(item => [item?.['@type'] ?? []].flat())
}

for (const page of pages) {
  const file = fileOf(page)
  if (!fs.existsSync(path.join(out, file))) {
    problems.push(`${page}: not built`)
    continue
  }
  const html = fs.readFileSync(path.join(out, file), 'utf8')
  const head = html.slice(0, html.indexOf('</head>'))
  const body = html.slice(html.indexOf('<body'))

  if (!/<title>[^<]+<\/title>/.test(head)) problems.push(`${page}: no title`)
  if (!meta(head, 'description')) problems.push(`${page}: no description`)

  const canonical = head.match(/<link[^>]*rel="canonical"[^>]*>/)?.[0]
  const canonicalUrl = canonical && attribute(canonical, 'href')
  const expected = page === '/' ? `${SITE}/` : `${SITE}${page}`
  if (canonicalUrl !== expected) problems.push(`${page}: canonical is ${canonicalUrl}, not ${expected}`)

  const image = meta(head, 'og:image')
  if (!image) problems.push(`${page}: no og:image (no image, and no site.shareImage in nuxt.config.ts)`)
  else if (!image.startsWith(`${SITE}/`)) problems.push(`${page}: og:image ${image} is not on ${SITE}`)
  else if (!fs.existsSync(path.join(out, decodeURIComponent(image.slice(SITE.length))))) {
    problems.push(`${page}: og:image ${image} is not in the build`)
  }

  const h1 = body.match(/<h1[\s>]/g)?.length ?? 0
  if (h1 !== 1) problems.push(`${page}: ${h1} h1, not 1`)

  // An empty alt can be written `alt` alone (that is what Vue writes for alt="").
  for (const img of body.match(/<img\b[^>]*>/g) ?? []) {
    if (!/\salt(?:=|[\s>])/.test(img)) problems.push(`${page}: img with no alt: ${img.slice(0, 120)}`)
  }

  const blocks = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
  const types = []
  for (const [, json] of blocks) {
    try {
      types.push(...typesOf(JSON.parse(json)))
    }
    catch (error) {
      problems.push(`${page}: JSON-LD does not parse (${error.message})`)
    }
  }
  for (const check of checks) {
    if (check.page === page && check.type && !types.includes(check.type)) {
      problems.push(`${page}: no ${check.type} JSON-LD`)
    }
  }
}

if (problems.length) {
  console.error(`SEO check failed:\n${problems.map(problem => `  - ${problem}`).join('\n')}`)
  process.exit(1)
}
console.log(`SEO check ok (${pages.length} page(s)).`)
