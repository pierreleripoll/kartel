/**
 * Adds schema.org data (JSON-LD) to the head of the page. Several objects give
 * several blocks. "<" is escaped, so a text of the content can't close the
 * <script> tag.
 */
export function useJsonLd(data: MaybeRefOrGetter<object[]>) {
  useHead({
    script: computed(() => toValue(data).map(item => ({
      type: 'application/ld+json',
      innerHTML: JSON.stringify(item).replace(/</g, '\\u003c'),
    }))),
  })
}
