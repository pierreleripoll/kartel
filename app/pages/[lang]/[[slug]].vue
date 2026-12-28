<template>
  <div v-if="page">
    <!-- The design shows no title. It is for a screen reader and for Google. -->
    <h1 class="visually-hidden">
      {{ page.title }}
    </h1>
    <PageBody
      :body="page.body"
      data-key-path="body"
    />
  </div>
</template>

<script setup lang="ts">
// /fr, /fr/tandem, /de/nachhaltigkeit: the page is a Markdown file of
// content/ (contentPathOf says which one). A URL with no file gives a 404.
const route = useRoute()
const path = contentPathOf(route.path)

const { data: page } = await useAsyncData(`page-${path}`, async () =>
  path ? await queryCollection('pages').path(path).first() : null,
)
if (!page.value) throw createError({ statusCode: 404, message: 'Page not found', fatal: true })

const seo = usePageSeo({
  title: page.value.title,
  description: page.value.description,
})

// For Google: who Kartel is, on the home page of each language.
const site = useSiteConfig()
if (menuEntryOf(route.path)?.key === 'home') {
  useJsonLd([{
    '@context': 'https://schema.org',
    '@type': 'Organization',
    'name': site.name,
    'description': page.value.description,
    'url': seo.url,
    // Not Klogo.svg: it is white, nobody sees it on a white page.
    'logo': `${site.url}/share.png`,
    'email': 'info@kartel.ch',
  }])
}
</script>
