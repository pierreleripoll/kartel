// What Kartel adds to the CMS. The "Vidéo YouTube" button is in kit.js.

// The German URLs that are not the name of the file. Same words as `menu` in
// app/utils/i18n.ts: change the two together.
const GERMAN_URLS = { durabilite: 'nachhaltigkeit', actualites: 'aktuelles' }

// "content/fr/durabilite.md" in the German pane gives the file
// "content/de/durabilite.md" and the page "/de/nachhaltigkeit".
kitPreviewLocate((file, locale) => {
  const [, folder, name] = file.match(/^content\/([^/]+)\/(.+)\.md$/)
  const lang = ['fr', 'de'].find(item => item === locale) ?? (folder === 'de' ? 'de' : 'fr')
  const words = name === 'index' ? [] : name.split('/')
  if (lang === 'de' && words.length) words[0] = GERMAN_URLS[words[0]] ?? words[0]
  return { file: `content/${lang}/${name}.md`, page: `/${[lang, ...words].join('/')}` }
})

// Live preview: the news, and each page (the names in config.yml).
kitPreview('news', 'index', 'tandem', 'durabilite')
