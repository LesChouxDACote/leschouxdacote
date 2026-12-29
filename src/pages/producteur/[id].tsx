import styled from "@emotion/styled"
import { pipe, Schema as Sc } from "effect"
import type { GetStaticPaths, GetStaticProps } from "next"
import type { ParsedUrlQuery } from "querystring"
import PinIcon from "src/assets/pin.svg"
import ProductCard from "src/cards/ProductCard"
import Breadcrumb, { Crumb } from "src/components/Breadcrumb"
import FollowButton from "src/components/FollowButton"
import Products from "src/components/Products"
import { COLORS, ISR_REVALIDATE, LAYOUT, SIZES, USER_ROLE } from "src/constants"
import {
  getDepartmentByCode,
  getDepartmentCodeFromAddress,
  getDepartmentPath,
  getDepartmentRegion,
} from "src/constants/regions"
import { firestore, getObject } from "src/helpers-api/firebase"
import { toPublicProducer } from "src/helpers-api/producer"
import { isProductActive } from "src/helpers/date"
import { atCity, formatPhone, getMapsLink, getMetaDescription, s, splitAddress } from "src/helpers/text"
import { getIdFromParam, getProducerPath, getProducerSlug, getSiteUrl } from "src/helpers/url"
import Layout from "src/layout"
import { ProductEncoded, ProductSchema } from "src/models/Product"
import ErrorPage from "src/pages/_error"
import type { Producer, PublicProducer } from "src/types/model"

const Title = styled.h1`
  a {
    font-size: ${SIZES.regular}px;
    font-weight: 300;
    color: ${COLORS.muted};
  }
  @media (min-width: ${LAYOUT.mobile}px) {
    br {
      display: none;
    }
    svg {
      margin: 0 8px 0 24px;
    }
  }
`
const Description = styled.p`
  white-space: pre-line;
`

interface Params extends ParsedUrlQuery {
  id: string
}

interface Props {
  producer: PublicProducer | null
  // annonces en ligne et annonces terminées, au moment où la page a été générée
  products?: ProductEncoded[]
  pastProducts?: ProductEncoded[]
}

const ProducerPage = ({ producer, products = [], pastProducts = [] }: Props) => {
  if (!producer) {
    return <ErrorPage statusCode={404} title="Producteur introuvable" />
  }

  const siteUrl = getSiteUrl()
  const producerPath = getProducerPath(producer)
  const producerUrl = `${siteUrl}${producerPath}`

  const { street, postalCode, city } = splitAddress(producer.address)
  const code = getDepartmentCodeFromAddress(producer.address)
  const department = code ? getDepartmentByCode(code) : null
  const region = code ? getDepartmentRegion(code) : null

  const activity = city ? `producteur local ${atCity(city)}` : "producteur local"
  const title = `${producer.name} – ${activity}${city && department ? ` (${department.code})` : ""}`
  // photo de l'annonce en ligne la plus récente (les annonces arrivent triées)
  const photo = products.find((product) => product.photo)?.photo

  const crumbs: Crumb[] = department
    ? [
        { name: "Accueil", href: "/" },
        ...(region ? [{ name: region.name }] : []),
        { name: department.name, href: getDepartmentPath(department) },
        { name: producer.name },
      ]
    : []

  // Commerce local schema.org (nom, adresse, téléphone, photo) et fil d'Ariane Accueil › Département › Producteur
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "LocalBusiness",
        name: producer.name,
        description: producer.description,
        url: producerUrl,
        telephone: producer.phone || undefined,
        address: city
          ? {
              "@type": "PostalAddress",
              streetAddress: street,
              postalCode,
              addressLocality: city,
              addressCountry: "FR",
            }
          : producer.address || undefined,
        image: photo || `${siteUrl}/opengraph.jpg`,
      },
      ...(department
        ? [
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Accueil", item: `${siteUrl}/` },
                {
                  "@type": "ListItem",
                  position: 2,
                  name: department.name,
                  item: `${siteUrl}${getDepartmentPath(department)}`,
                },
                { "@type": "ListItem", position: 3, name: producer.name, item: producerUrl },
              ],
            },
          ]
        : []),
    ],
  }

  return (
    <Layout
      title={title}
      ogTitle={title}
      description={getMetaDescription(`${producer.name}, ${activity}`, producer.description)}
      canonical={producerUrl}
      image={photo}
      largeImage={Boolean(photo)}
      noindex={products.length === 0}
      jsonLd={jsonLd}
    >
      {crumbs.length > 0 && <Breadcrumb items={crumbs} />}
      <Title>
        {producer.name}
        <br />
        <a href={getMapsLink(producer)} target="_blank" rel="noopener">
          <PinIcon /> {producer.address}
        </a>
      </Title>
      <h2>Description</h2>
      <Description>{producer.description}</Description>
      <h2>E-mail</h2>
      <p>
        <a href={`mailto:${producer.email}`}>{producer.email}</a>
      </p>
      <h2>Téléphone</h2>
      <p>
        <a href={`tel:${producer.phone}`}>{formatPhone(producer.phone)}</a>
      </p>
      <FollowButton producer={producer.objectID} />
      <h2>
        {products.length > 0 ? `${products.length} annonce${s(products.length)} en ligne` : "Aucune annonce en ligne"}
      </h2>
      {products.length > 0 && (
        <Products $col={3}>
          {products.map((product) => (
            <ProductCard key={product.objectID} product={product} />
          ))}
        </Products>
      )}
      {pastProducts.length > 0 && (
        <>
          <h2>Anciennes annonces</h2>
          <Products $col={3}>
            {pastProducts.map((product) => (
              <ProductCard key={product.objectID} product={product} />
            ))}
          </Products>
        </>
      )}
    </Layout>
  )
}

export const getStaticProps: GetStaticProps<Props, Params> = async ({ params }) => {
  const { id: param } = params as Params
  const id = getIdFromParam(param)
  if (!id) {
    return { notFound: true }
  }
  const producer = getObject<Producer>(await firestore.collection("users").doc(id).get())
  // un compte acheteur n'a pas de page : elle montrerait son adresse e-mail
  if (!producer || producer.role !== USER_ROLE.PRODUCER) {
    return { notFound: true }
  }

  // Ancienne adresse (identifiant seul), nom ou ville modifiés : renvoi permanent vers l'adresse actuelle
  if (param !== getProducerSlug(producer)) {
    return { redirect: { destination: getProducerPath(producer), permanent: true }, revalidate: ISR_REVALIDATE }
  }

  const { docs } = await firestore.collection("products").where("uid", "==", id).get()

  const products = pipe(
    docs.map(getObject),
    Sc.decodeUnknownSync(Sc.Array(ProductSchema)),
    Sc.encodeSync(Sc.Array(ProductSchema)),
  )
  // les plus récentes d'abord
  const sorted = [...products].sort((a, b) => (b.published ?? b.created) - (a.published ?? a.created))
  const now = Date.now()

  return {
    props: {
      producer: toPublicProducer(producer),
      products: sorted.filter(({ expires }) => isProductActive(expires, now)),
      pastProducts: sorted.filter(({ expires }) => !isProductActive(expires, now)),
    },
    revalidate: ISR_REVALIDATE,
  }
}

export const getStaticPaths: GetStaticPaths<Params> = async () => {
  const producers = await firestore.collection("users").where("role", "==", USER_ROLE.PRODUCER).get()

  return {
    paths: producers.docs.map((doc) => ({ params: { id: getProducerSlug(getObject(doc) as Producer) } })),
    fallback: "blocking",
  }
}

export default ProducerPage
