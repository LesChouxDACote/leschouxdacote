import Head from "next/head"

const CONFIG = {
  title: "Les Choux d'à Côté",
  tagline: "Vente directe : Le circuit plus court des produits alimentaires",
  description:
    "Les Choux d'à Côté - Producteurs, publiez gratuitement des annonces de vos produits. Acheteurs, découvrez les produits locaux près de chez vous.",
  image: process.env.NEXT_PUBLIC_URL + "/opengraph.jpg",
  social: {
    twitter: "https://twitter.com/leschouxdacote",
  },
}

export interface SEOProps {
  title?: string
  description?: string
  image?: string
  noindex?: boolean
  ogTitle?: string
  // adresse complète de référence de la page (balise canonical et og:url)
  canonical?: string
  // données structurées schema.org, rendues en JSON-LD
  jsonLd?: Record<string, unknown>
  // grande image dans les aperçus de partage
  largeImage?: boolean
}

// `<` échappé : une chaîne contenant « </script> » ne peut pas refermer la balise
const serializeJsonLd = (data: Record<string, unknown>) => JSON.stringify(data).replace(/</g, "\\u003c")

const SEO = ({ title, description, image, noindex, ogTitle, canonical, jsonLd, largeImage }: SEOProps) => {
  const pageTitle = title ? `${title} | ${CONFIG.title}` : `${CONFIG.title} | ${CONFIG.tagline}`
  const pageDesc = description || CONFIG.description

  return (
    <Head>
      <title>{pageTitle}</title>
      <meta name="description" content={pageDesc} />
      {canonical && <link rel="canonical" href={canonical} />}
      <meta property="og:type" content="website" />
      <meta property="og:title" content={ogTitle || pageTitle} />
      <meta property="og:description" content={pageDesc} />
      <meta property="og:site_name" content={CONFIG.title} />
      <meta property="og:image" content={image || CONFIG.image} />
      {canonical && <meta property="og:url" content={canonical} />}
      <meta property="twitter:card" content={largeImage ? "summary_large_image" : "summary"} />
      <meta property="twitter:creator" content={CONFIG.social.twitter} />
      <meta property="twitter:title" content={pageTitle} />
      <meta property="twitter:description" content={pageDesc} />
      {noindex && <meta name="robots" content="noindex, follow" />}
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />}
    </Head>
  )
}

export default SEO
