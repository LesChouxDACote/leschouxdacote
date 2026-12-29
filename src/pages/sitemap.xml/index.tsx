import { GetServerSideProps } from "next"
import { getServerSideSitemapLegacy, ISitemapField } from "next-sitemap"
import { SSR_CACHE_HEADER, USER_ROLE } from "src/constants"
import { getHelpHref, HELP_TOPICS } from "src/constants/aide"
import { DEPARTMENTS, getDepartmentPath, getProductDepartmentCode } from "src/constants/regions"
import { firestore, getObject } from "src/helpers-api/firebase"
import { isProductActive } from "src/helpers/date"
import { getProducerPath, getProductPath, getSiteUrl } from "src/helpers/url"
import type { Producer, Product } from "src/types/model"

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const producersSnapshot = await firestore.collection("users").get()
  const productsSnapshot = await firestore.collection("products").get()

  const URL = getSiteUrl()

  const fields: ISitemapField[] = [
    {
      loc: URL + "/",
      changefreq: "weekly",
      priority: 0.5,
    },
    {
      loc: URL + "/recherche",
      changefreq: "daily",
      priority: 0.3,
    },
    {
      loc: URL + "/aide",
      changefreq: "monthly",
      priority: 0.3,
    },
    ...HELP_TOPICS.map((topic): ISitemapField => ({
      loc: URL + getHelpHref(topic.slug),
      changefreq: "monthly",
      priority: 0.3,
    })),
  ]

  // Annonces en ligne seulement : une annonce expirée ou désactivée n'est pas proposée aux moteurs de recherche
  const now = Date.now()
  // Producteurs ayant au moins une annonce en ligne : les seuls proposés aux moteurs de recherche
  const activeProducers = new Set<string>()
  const activeDepartments = new Set<string>()
  productsSnapshot.forEach((doc) => {
    const product = getObject(doc) as Product
    if (!isProductActive(product.expires, now)) {
      return
    }
    if (product.uid) {
      activeProducers.add(product.uid)
    }
    const departmentCode = getProductDepartmentCode(product)
    if (departmentCode) {
      activeDepartments.add(departmentCode)
    }
    fields.push({
      loc: URL + getProductPath({ objectID: doc.id, title: product.title ?? "", city: product.city ?? "" }),
      changefreq: "daily",
      lastmod: new Date(product.updated || product.created).toISOString(),
      priority: 1.0,
    })
  })

  // Pages « Producteurs locaux en … » des départements qui ont au moins une annonce en ligne (les autres sont en noindex)
  DEPARTMENTS.filter(({ code }) => activeDepartments.has(code)).forEach((department) => {
    fields.push({
      loc: URL + getDepartmentPath(department),
      changefreq: "daily",
      priority: 0.9,
    })
  })

  producersSnapshot.forEach((doc) => {
    const producer = getObject(doc) as Producer
    // Producteur sans annonce en ligne : sa page reste visible, mais n'est pas mise en avant
    if (producer.role !== USER_ROLE.PRODUCER || !activeProducers.has(doc.id)) {
      return
    }
    fields.push({
      loc: URL + getProducerPath({ objectID: doc.id, name: producer.name, address: producer.address }),
      changefreq: "daily",
      lastmod: new Date(producer.updated || producer.created).toISOString(),
      priority: 0.8,
    })
  })

  ctx.res.setHeader("cache-control", SSR_CACHE_HEADER)

  return getServerSideSitemapLegacy(ctx, fields)
}

const NoOp = () => {
  // Default export to prevent Next.js errors
}

export default NoOp
