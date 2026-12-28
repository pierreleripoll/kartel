/**
 * Live preview of /admin. The preview pane of the CMS (kitPreview in
 * public/admin/kit.js) opens the page in an iframe with ?preview. For a normal
 * visitor this plugin does nothing and loads nothing more.
 */
export default defineNuxtPlugin((nuxtApp) => {
  if (window.parent === window) return
  if (!new URLSearchParams(location.search).has('preview')) return

  // After the hydration: before, the HTML of the build must stay as it is.
  onNuxtReady(async () => {
    const { startPreview } = await import('../cms-preview/runtime')
    startPreview(nuxtApp)
  })
})
