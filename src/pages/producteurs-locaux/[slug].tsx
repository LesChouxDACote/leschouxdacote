import styled from "@emotion/styled"
import { Schema as Sc } from "effect"
import type { GetStaticPaths, GetStaticProps } from "next"
import NextLink from "next/link"
import type { ParsedUrlQuery } from "querystring"
import ProductCard from "src/cards/ProductCard"
import { LinkButton } from "src/components/Button"
import Products from "src/components/Products"
import { COLORS, ISR_REVALIDATE, LAYOUT, RADIUS, SIZES, USER_ROLE } from "src/constants"
import { DEPARTMENTS_IN, DEPARTMENTS_INTRO } from "src/constants/departmentsIntro"
import {
  DEPARTMENTS,
  getDepartmentBySlug,
  getDepartmentCodeFromAddress,
  getDepartmentPath,
  getDepartmentRegion,
  getDepartmentSearchQuery,
  getProductDepartmentCode,
  type Department,
} from "src/constants/regions"
import { firestore, getObject } from "src/helpers-api/firebase"
import { isProductActive } from "src/helpers/date"
import { getSiteUrl } from "src/helpers/url"
import Layout from "src/layout"
import { ProductEncoded, ProductSchema } from "src/models/Product"
import type { Producer } from "src/types/model"

// Page « Producteurs locaux en … » d'un département : annonces en ligne et producteurs installés, pour les moteurs
// de recherche. Sans annonce en ligne, la page reste accessible (menu des régions) mais n'est pas indexée.

const Breadcrumb = styled.nav`
  font-size: ${SIZES.small}px;
  color: ${COLORS.muted};
  ol {
    display: flex;
    flex-wrap: wrap;
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li + li::before {
    content: "›";
    margin: 0 8px;
  }
  a {
    color: ${COLORS.muted};
  }
`
const Intro = styled.section`
  background-color: ${COLORS.white};
  border: 1px solid ${COLORS.border};
  border-radius: ${RADIUS}px;
  padding: 16px 24px;
  margin: 16px 0 32px;
  p {
    margin: 0 0 8px;
  }
  p:last-of-type {
    margin-bottom: 0;
  }
`
const MapLink = styled(NextLink)`
  display: inline-block;
  margin-top: 12px;
  color: ${COLORS.green};
  text-decoration: underline;
`
const LinkList = styled.ul`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px 24px;
  list-style: none;
  padding: 0;
  margin: 0 0 32px;
  @media (max-width: ${LAYOUT.mobile}px) {
    grid-template-columns: 1fr;
  }
  a {
    color: ${COLORS.green};
  }
  span {
    color: ${COLORS.muted};
    font-size: ${SIZES.small}px;
  }
`
const Empty = styled.section`
  text-align: center;
  margin: 32px 0;
  p {
    font-size: ${SIZES.subtitle}px;
  }
`
const Section = styled.section`
  margin-top: 48px;
`

interface Params extends ParsedUrlQuery {
  slug: string
}

interface ProducerLink {
  objectID: string
  name: string
  products: number
}

interface Props {
  department: Department
  products: ProductEncoded[]
  producers: ProducerLink[]
}

const TOP_TAGS = 5

// « 12 annonces de producteurs locaux en Gironde : miel, œufs, légumes… » : nombre d'annonces et mots-clés les plus
// fréquents, recalculés à chaque régénération de la page
const getDepartmentSummary = (place: string, products: Pick<ProductEncoded, "_tags">[]) => {
  const counts = new Map<string, number>()
  products.forEach(({ _tags }) =>
    new Set((_tags ?? []).map((tag) => tag.trim().toLowerCase()).filter((tag) => tag && !tag.startsWith("_"))).forEach(
      (tag) => counts.set(tag, (counts.get(tag) ?? 0) + 1),
    ),
  )
  const tags = [...counts.entries()]
    .sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b, "fr"))
    .slice(0, TOP_TAGS)
    .map(([tag]) => tag)
  const count = products.length
  const ads = count > 1 ? `${count} annonces de producteurs locaux` : "1 annonce d'un producteur local"
  return `${ads} ${place}${tags.length ? ` : ${tags.join(", ")}…` : "."}`
}

const DepartmentPage = ({ department, products, producers }: Props) => {
  const { code, name } = department
  const place = DEPARTMENTS_IN[code] ?? `en ${name}`
  const region = getDepartmentRegion(code)
  const intro = DEPARTMENTS_INTRO[code]
  const url = `${getSiteUrl()}${getDepartmentPath(department)}`
  const empty = products.length === 0
  const summary = getDepartmentSummary(place, products)
  const searchHref = { pathname: "/recherche", query: getDepartmentSearchQuery(department) }

  // Fil d'Ariane schema.org : Accueil › Région › Département
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Accueil", item: `${getSiteUrl()}/` },
      ...(region ? [{ "@type": "ListItem", position: 2, name: region.name }] : []),
      { "@type": "ListItem", position: region ? 3 : 2, name, item: url },
    ],
  }

  const neighbours = (region?.departments ?? []).filter((item) => item.code !== code)

  return (
    <Layout
      title={`Producteurs locaux ${place} (${code})`}
      description={empty ? `Producteurs locaux et vente directe ${place} (${code}). ${intro ?? ""}`.trim() : summary}
      canonical={url}
      jsonLd={jsonLd}
      noindex={empty}
    >
      <Breadcrumb aria-label="Fil d'Ariane">
        <ol>
          <li>
            <NextLink href="/">Accueil</NextLink>
          </li>
          {region && <li>{region.name}</li>}
          <li aria-current="page">{name}</li>
        </ol>
      </Breadcrumb>
      <h1>
        Producteurs locaux {place} ({code})
      </h1>
      <Intro>
        {!empty && <p>{summary}</p>}
        {intro && <p>{intro}</p>}
        <MapLink href={searchHref}>Voir sur la carte</MapLink>
      </Intro>

      {empty ? (
        <>
          <Empty>
            <p>Pas encore d&apos;annonce dans ce département.</p>
            <LinkButton href="/inscription" $variant="green">
              Producteur {place} ? Publiez gratuitement vos annonces
            </LinkButton>
          </Empty>
          {neighbours.length > 0 && (
            <>
              <h2>Autres départements{region ? ` de la région ${region.name}` : ""}</h2>
              <LinkList>
                {neighbours.map((item) => (
                  <li key={item.code}>
                    <NextLink href={getDepartmentPath(item)}>
                      {item.name} ({item.code})
                    </NextLink>
                  </li>
                ))}
              </LinkList>
            </>
          )}
        </>
      ) : (
        <>
          <h2>{products.length > 1 ? `${products.length} annonces en ligne` : "1 annonce en ligne"}</h2>
          <Products $col={3}>
            {products.map((product) => (
              <ProductCard key={product.objectID} product={product} />
            ))}
          </Products>
        </>
      )}

      {producers.length > 0 && (
        <Section>
          <h2>Les producteurs {place}</h2>
          <LinkList>
            {producers.map((producer) => (
              <li key={producer.objectID}>
                <NextLink href={`/producteur/${producer.objectID}`}>{producer.name}</NextLink>
                {producer.products > 0 && (
                  <span>
                    {" "}
                    ({producer.products} annonce{producer.products > 1 ? "s" : ""})
                  </span>
                )}
              </li>
            ))}
          </LinkList>
        </Section>
      )}
    </Layout>
  )
}

const decodeProduct = Sc.decodeUnknownSync(ProductSchema)
const encodeProduct = Sc.encodeSync(ProductSchema)

export const getStaticProps: GetStaticProps<Props, Params> = async ({ params }) => {
  const department = getDepartmentBySlug((params as Params).slug)
  if (!department) {
    return { notFound: true }
  }
  const { code } = department

  // Toutes les annonces en ligne : leur champ `dpt` est parfois absent ou « undefined » (anciennes annonces), le
  // département se lit alors dans le code postal de l'adresse (getProductDepartmentCode)
  const [productsSnapshot, producersSnapshot] = await Promise.all([
    firestore.collection("products").where("expires", ">", new Date()).get(),
    firestore.collection("users").where("role", "==", USER_ROLE.PRODUCER).get(),
  ])

  // Annonces en ligne, les plus récentes d'abord ; une annonce illisible est écartée plutôt que de casser la page
  const now = Date.now()
  const products: ProductEncoded[] = []
  productsSnapshot.docs.forEach((doc) => {
    try {
      const product = decodeProduct(getObject(doc))
      if (getProductDepartmentCode(product) === code && isProductActive(product.expires, now)) {
        // les créneaux ne servent pas aux cartes et ne passent pas la sérialisation de Next ; la carte affiche le
        // département retrouvé
        products.push({ ...encodeProduct(product), dpt: code, slots: [] })
      }
    } catch {
      // annonce ancienne ou incomplète
    }
  })
  products.sort((a, b) => (b.published ?? b.created) - (a.published ?? a.created))

  const counts = new Map<string, number>()
  products.forEach(({ uid }) => counts.set(uid, (counts.get(uid) ?? 0) + 1))

  const producers: ProducerLink[] = producersSnapshot.docs
    .map((doc) => getObject<Producer>(doc))
    .filter((producer): producer is Producer => Boolean(producer?.name))
    .filter((producer) => getDepartmentCodeFromAddress(producer.address) === code)
    .map(({ objectID, name }) => ({ objectID, name, products: counts.get(objectID) ?? 0 }))
    .sort((a, b) => b.products - a.products || a.name.localeCompare(b.name, "fr"))

  return { props: { department, products, producers }, revalidate: ISR_REVALIDATE }
}

export const getStaticPaths: GetStaticPaths<Params> = async () => ({
  paths: DEPARTMENTS.map(({ slug }) => ({ params: { slug } })),
  fallback: "blocking",
})

export default DepartmentPage
