<template>
  <article
    v-if="article"
    class="news-article"
  >
    <p
      class="news-date"
      data-key-path="date"
    >
      <time :datetime="article.date">{{ formatDate(article.date, lang) }}</time>
    </p>
    <h1 data-key-path="title">
      {{ article.title }}
    </h1>

    <figure
      v-if="article.image"
      data-key-path="image"
    >
      <ThumbhashImage
        :image="article.image"
        sizes="sm:100vw md:740px"
        priority
      />
      <figcaption v-if="article.image.caption || article.image.credit">
        <span v-if="article.image.caption">{{ article.image.caption }}</span>
        <span
          v-if="article.image.credit"
          class="credit"
        >{{ article.image.credit }}</span>
      </figcaption>
    </figure>

    <ContentRenderer
      :value="article"
      class="prose"
      data-key-path="body"
    />

    <p class="back">
      <NuxtLink :to="newsPath(lang)">
        ← {{ labels[lang].back }}
      </NuxtLink>
    </p>
  </article>
</template>

<script setup lang="ts">
const props = defineProps<{
  lang: Lang
}>()

// /de/aktuelles/<slug> is the file content/de/actualites/<slug>.md.
const route = useRoute()
const path = contentPathOf(route.path)

const { data: article } = await useAsyncData(`news-${path}`, async () =>
  path ? await queryCollection('news').path(path).first() : null,
)
if (!article.value) throw createError({ statusCode: 404, message: 'Page not found', fatal: true })

const seo = usePageSeo({
  title: `${article.value.title} · Kartel`,
  description: article.value.description,
  image: article.value.image,
})
useSeoMeta({ ogType: 'article' })

// For Google: the news item.
const site = useSiteConfig()
useJsonLd(() => article.value
  ? [{
      '@context': 'https://schema.org',
      '@type': 'NewsArticle',
      'headline': article.value.title,
      'description': article.value.description,
      'datePublished': article.value.date,
      'inLanguage': props.lang,
      'url': seo.url,
      'image': seo.image,
      'publisher': { '@type': 'Organization', 'name': site.name, 'url': site.url },
    }]
  : [])
</script>

<style scoped>
.news-article {
  max-width: var(--text-width);
  margin: 0 auto;
}

.news-date {
  color: var(--color-muted);
  margin-bottom: 10px;
}

h1 {
  margin: 0 0 30px;
}

figure {
  margin: 0 0 30px;
}

figcaption {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0 1rem;
  margin-top: 8px;
  font-size: 0.8em;
  color: var(--color-muted);
}

.credit {
  margin-left: auto;
}

.back {
  margin-top: 30px;
}
</style>
