// What the kit adds to Sveltia CMS. Same file in every site, it comes with the
// sync: write the code of the site in public/admin/site.js, not here.
// A plain script, loaded by index.html after Sveltia and before site.js.

// The "Vidéo YouTube" button of the text editor. It writes the block that
// app/components/content/YoutubeLite.vue draws:
//
//   ::youtube-lite{id="aqz-KE-bpKQ" title="Big Buck Bunny"}
//   ::
//
// The editor can paste the full address of the video, only the id is kept.
function youtubeId(value) {
  const text = String(value ?? '').trim()
  const match = text.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/)([\w-]{6,})/)
  return match ? match[1] : text
}

// A quote would close the attribute and break the page.
function attr(value) {
  return String(value ?? '').replaceAll('"', '').trim()
}

CMS.registerEditorComponent({
  id: 'youtube',
  label: 'Vidéo YouTube',
  icon: 'smart_display',
  fields: [
    {
      name: 'id',
      label: 'Adresse de la vidéo',
      widget: 'string',
      hint: 'Collez l\'adresse YouTube, par exemple https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    },
    {
      name: 'title',
      label: 'Titre',
      widget: 'string',
      required: false,
      hint: 'Lu par les lecteurs d\'écran. Il n\'est pas affiché.',
    },
  ],
  pattern: /^::youtube-lite\{id="(?<id>[^"]*)"(?: title="(?<title>[^"]*)")?\}\n::$/m,
  fromBlock: match => ({
    id: match.groups.id,
    title: match.groups.title ?? '',
  }),
  toBlock: ({ id, title }) => {
    const cleanTitle = attr(title)
    return `::youtube-lite{id="${attr(youtubeId(id))}"${cleanTitle ? ` title="${cleanTitle}"` : ''}}\n::`
  },
  toPreview: ({ id }) =>
    `<img src="https://i.ytimg.com/vi/${attr(youtubeId(id))}/hqdefault.jpg" alt="" style="max-width: 100%">`,
})

// Live preview: the right pane of the editor shows the real page of the site.
//
// Sveltia draws the preview with a React component (createClass and h are
// globals). This one draws an iframe of the page, opened with ?preview, and
// sends it the form at each change. In the site,
// app/plugins/cms-preview.client.ts receives it and puts it in the page.
//
// A site calls it in public/admin/site.js, with the names of its preview
// templates: the name of a folder collection, or the name of a file in a files
// collection. Example: kitPreview('projets', 'index')
const PREVIEW_ORIGIN = location.origin
const IMAGE_EXTENSION = /\.(?:avif|gif|jpe?g|png|svg|webp)$/i
const MARKDOWN_IMAGE = /!\[[^\]]*\]\(\s*<?([^\s)>]+)/g

// "content/projets/exemple.md" gives "/projets/exemple", "content/index.md" gives "/".
function pageOfFile(file) {
  const path = file.replace(/^content\//, '').replace(/\.[^./]+$/, '').replace(/(?:^|\/)index$/, '')
  return `/${path}`
}

// Change of Kartel, keep it at the next sync. Here the URL of a page is not
// always the name of its file, and an entry has one file per language.
// site.js can give a function: fn(file, locale) returns { file, page }, the file
// of this language and the URL of its page. With no function, nothing changes.
let previewLocate = file => ({ file, page: pageOfFile(file) })

function kitPreviewLocate(fn) {
  previewLocate = fn
}

// The image paths in the form: strings that end with an image extension, and
// the images written in a Markdown text.
function imagePaths(value, found = []) {
  if (typeof value === 'string') {
    if (IMAGE_EXTENSION.test(value)) found.push(value)
    for (const match of value.matchAll(MARKDOWN_IMAGE)) found.push(match[1])
  }
  else if (value && typeof value === 'object') {
    for (const item of Object.values(value)) imagePaths(item, found)
  }
  return found
}

const KitPreview = createClass({
  getInitialState() {
    // The file of the entry. A new entry has no file yet: it takes the place
    // of the first entry of the collection, on the page of that entry.
    return { file: this.props.entry.get('path') || '', noHost: false }
  },

  componentDidMount() {
    this.ready = false
    this.last = ''
    // The page says when it is ready to receive the form.
    this.onMessage = (event) => {
      if (event.origin !== PREVIEW_ORIGIN || !this.iframe || event.source !== this.iframe.contentWindow) return
      if (event.data?.type === 'kit-preview-focus') return this.focusField(event.data.keyPath)
      if (event.data?.type !== 'kit-preview-ready') return
      this.ready = true
      this.last = ''
      this.send()
    }
    window.addEventListener('message', this.onMessage)
    if (!this.state.file) this.findHost()
  },

  // Sveltia calls this at each key. Wait for a short pause before sending.
  componentDidUpdate() {
    clearTimeout(this.timer)
    this.timer = setTimeout(this.send, 120)
  },

  componentWillUnmount() {
    this.unmounted = true
    clearTimeout(this.timer)
    window.removeEventListener('message', this.onMessage)
  },

  // A click on an element with data-key-path in the page. Sveltia selects the
  // field when such an element of its own pane is clicked, so we click a
  // hidden copy there.
  focusField(keyPath) {
    if (typeof keyPath !== 'string' || !this.iframe) return
    const element = this.iframe.ownerDocument.createElement('span')
    element.hidden = true
    element.setAttribute('data-key-path', keyPath)
    this.iframe.ownerDocument.body.append(element)
    element.click()
    element.remove()
  },

  async findHost() {
    let entries = []
    try {
      entries = await this.props.getCollection(this.props.entry.get('collection'))
    }
    catch {
      // No collection: the same as an empty one.
    }
    if (this.unmounted) return
    const file = entries.map(entry => entry.get('path')).find(Boolean)
    this.setState(file ? { file } : { noHost: true })
  },

  // Not in the state: the language of the pane can change (change of Kartel).
  place() {
    return previewLocate(this.state.file, this.props.locale)
  },

  message() {
    const data = this.props.entry.get('data')?.toJS() ?? {}
    const images = {}
    for (const src of imagePaths(data)) {
      // Only the images that the CMS has in memory. The site has the others.
      const url = String(this.props.getAsset(src) ?? '')
      if (url.startsWith('blob:')) images[src] = url
    }
    return { type: 'kit-preview', file: this.place().file, data, images }
  },

  send() {
    if (!this.ready || !this.iframe?.contentWindow) return
    const message = this.message()
    const json = JSON.stringify(message)
    if (json === this.last) return
    this.last = json
    this.iframe.contentWindow.postMessage(message, PREVIEW_ORIGIN)
  },

  render() {
    if (this.state.noHost) {
      return h('p', { style: { fontFamily: 'sans-serif', padding: '1em' } },
        'L\'aperçu du site sera affiché après l\'enregistrement de la première fiche.')
    }
    if (!this.state.file) return null
    return h('iframe', {
      ref: (element) => { this.iframe = element },
      // A full URL: the preview pane of Sveltia is itself an iframe with a blob: URL.
      // The URL does not change when you type, so the page is not loaded again.
      src: `${PREVIEW_ORIGIN}${this.place().page}?preview`,
      title: 'Aperçu du site',
      // Fills the pane, whatever the height of the parent.
      style: { position: 'fixed', inset: 0, width: '100%', height: '100%', border: 0 },
    })
  },
})

function kitPreview(...names) {
  for (const name of names) CMS.registerPreviewTemplate(name, KitPreview)
}
