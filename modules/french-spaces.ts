import { relative, resolve, sep } from 'node:path'
import { defineNuxtModule } from '@nuxt/kit'

// French typography: a space before ; : ! ? » and after « must not break the
// line. The editors type a normal space in the CMS, so the build puts a
// no-break space there (U+00A0, same width as a normal space). It works on
// every text of the content: the frontmatter and the Markdown body. Code in
// the body (`code` and code blocks) does not change.
//
// On for all the content by default. In nuxt.config.ts:
//   frenchSpaces: { enabled: false }   a site that is not in French
//   frenchSpaces: { dirs: ['fr'] }     only content/fr (a site with two languages)

export interface ModuleOptions {
  enabled: boolean
  /** Folders of content/ where the rule applies. Empty: all the content. */
  dirs: string[]
}

const NBSP = '\u00A0'

export function frenchSpaces(text: string): string {
  return text
    .replace(/ +([;:!?»])/g, `${NBSP}$1`)
    .replace(/« +/g, `«${NBSP}`)
}

// A node of the Markdown body is [tag, props, ...children].
function isCode(value: unknown[]): boolean {
  const [tag, props] = value
  return (tag === 'pre' || tag === 'code')
    && !!props && typeof props === 'object' && !Array.isArray(props)
}

function walk(value: unknown): unknown {
  if (typeof value === 'string') return frenchSpaces(value)
  if (Array.isArray(value)) {
    if (isCode(value)) return value
    for (let i = 0; i < value.length; i++) value[i] = walk(value[i])
    return value
  }
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      (value as Record<string, unknown>)[key] = walk(item)
    }
  }
  return value
}

export default defineNuxtModule<ModuleOptions>({
  meta: { name: 'french-spaces', configKey: 'frenchSpaces' },
  defaults: { enabled: true, dirs: [] },
  setup(options, nuxt) {
    if (!options.enabled) return
    const contentDir = resolve(nuxt.options.rootDir, 'content')
    const inDirs = (path: string) => {
      if (options.dirs.length === 0) return true
      const file = relative(contentDir, resolve(contentDir, path)).split(sep).join('/')
      return options.dirs.some(dir => file.startsWith(`${dir.replace(/\/+$/, '')}/`))
    }

    // The hook comes from @nuxt/content.
    nuxt.hook('content:file:afterParse' as never, (({ file, content }: {
      file: { path: string }
      content: Record<string, unknown>
    }) => {
      if (inDirs(file.path)) walk(content)
    }) as never)
  },
})
