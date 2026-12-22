export function pageHead(
  title: string,
  description: string,
  path: string,
  type = "website",
  structuredData?: Record<string, unknown>
) {
  const full = `${title} — WaveLibrary`;
  return {
    meta: [
      { title: full },
      { name: "description", content: description },
      { property: "og:title", content: full },
      { property: "og:description", content: description },
      { property: "og:type", content: type },
      { property: "og:url", content: path },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: path }],
    ...(structuredData
      ? {
          scripts: [
            {
              type: "application/ld+json",
              children: JSON.stringify(structuredData),
            },
          ],
        }
      : {}),
  };
}
