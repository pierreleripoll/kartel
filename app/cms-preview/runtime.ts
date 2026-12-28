import type { NuxtApp } from '#app'
import { useImageMeta } from '../composables/useImageMeta'

/**
 * Live preview, page side. Loaded only in the preview pane of /admin, by
 * app/plugins/cms-preview.client.ts. The admin side is kitPreview in
 * public/admin/kit.js.
 */

/** Sent by the admin each time the form changes. */
interface PreviewMessage {
  type: 'kit-preview'
  /** "content/projets/exemple.md". For a new entry, the file of the entry it replaces. */
  file: string
  /** The fields of the form, as the CMS has them. Nothing is checked: a field can be empty or missing. */
  data: Record<string, unknown>
  /** Images that the CMS has in memory: path in the content -> blob: URL. */
  images: Record<string, string>
}

type Item = Record<string, unknown>

interface Node {
  tag?: string
  props?: Record<string, unknown>
  children?: Node[]
}

/**
 * Receives the form of the CMS and puts it in the data of the page, in place
 * of the item of the same file. The page draws itself again, with no other change.
 */
export function startPreview(nuxtApp: NuxtApp) {
  // Always start from the data of the build: the form is the only change.
  const buildData = new Map<string, unknown>()
  let latest: PreviewMessage | undefined

  window.addEventListener('message', async (event: MessageEvent<PreviewMessage>) => {
    // The message comes from the admin page itself (top), not from the iframe
    // that Sveltia puts between the two.
    if (event.origin !== location.origin || event.source !== window.top) return
    if (event.data?.type !== 'kit-preview') return

    const message = event.data
    latest = message
    const body = typeof message.data.body === 'string'
      ? await parseBody(message.data.body, message.images)
      : undefined
    // A newer message came while the Markdown was read.
    if (latest !== message) return

    const stem = message.file.replace(/^content\//, '').replace(/\.[^./]+$/, '')
    for (const key of Object.keys(nuxtApp.payload.data)) {
      if (!buildData.has(key)) buildData.set(key, nuxtApp.payload.data[key])
      const value = replaceItem(buildData.get(key), stem, item => previewItem(item, message, body))
      if (value === undefined) continue
      nuxtApp.runWithContext(() => {
        useNuxtData<unknown>(key).data.value = value
      })
    }
  })

  // A click on an element with data-key-path="title" selects the field
  // "title" in the form. The admin does the rest.
  document.addEventListener('click', (event) => {
    const element = (event.target as Element | null)?.closest?.('[data-key-path]')
    const keyPath = element?.getAttribute('data-key-path')
    if (keyPath) window.top?.postMessage({ type: 'kit-preview-focus', keyPath }, location.origin)
  })

  // The admin waits for this before it sends the form.
  window.top?.postMessage({ type: 'kit-preview-ready' }, location.origin)
}

function isItem(value: unknown, stem: string): value is Item {
  return !!value && typeof value === 'object' && (value as Item).stem === stem
}

/** The value with the item of this file replaced, or undefined if it has none. */
function replaceItem(value: unknown, stem: string, make: (item: Item) => Item): unknown {
  if (isItem(value, stem)) return make(value)
  if (!Array.isArray(value)) return undefined
  const index = value.findIndex(item => isItem(item, stem))
  if (index === -1) return undefined
  return value.map((item, i) => (i === index ? make(item) : item))
}

/** The item of the build, with the fields of the form. */
function previewItem(buildItem: Item, { data, images }: PreviewMessage, body: unknown): Item {
  const fields: Item = { ...data }
  delete fields.body
  const item = { ...buildItem, ...(swapImages(fields, images) as Item) }
  if (body && 'body' in buildItem) item.body = body
  return item
}

/**
 * A new image is not in the manifest yet: the build made no small images for
 * it. It shows its blob: URL, as a plain <img>. An image of the build keeps
 * its normal URL.
 */
function imageUrl(src: string, images: Record<string, string>): string {
  const url = images[src]
  return url && !useImageMeta(src) ? url : src
}

function swapImages(value: unknown, images: Record<string, string>): unknown {
  if (typeof value === 'string') return imageUrl(value, images)
  if (Array.isArray(value)) return value.map(item => swapImages(item, images))
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, swapImages(item, images)]))
  }
  return value
}

/** Same result as the build: the tree of MDC, in the short form of Nuxt Content. */
async function parseBody(markdown: string, images: Record<string, string>): Promise<unknown> {
  const [{ parseMarkdown }, { compressTree }] = await Promise.all([
    import('@nuxtjs/mdc/runtime/parser/index'),
    import('@nuxt/content/runtime'),
  ])
  const { body } = await parseMarkdown(markdown, { highlight: false, toc: false })
  swapBodyImages(body as Node, images)
  return compressTree(body)
}

function swapBodyImages(node: Node, images: Record<string, string>) {
  if (node.tag === 'img' && typeof node.props?.src === 'string') {
    node.props.src = imageUrl(node.props.src, images)
  }
  for (const child of node.children ?? []) swapBodyImages(child, images)
}
