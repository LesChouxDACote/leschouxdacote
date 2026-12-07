import styled from "@emotion/styled"
import ChevronLeft from "@mui/icons-material/ChevronLeft"
import ChevronRight from "@mui/icons-material/ChevronRight"
import { useEffect, useRef, useState } from "react"
import { ProductInfos } from "src/cards/ProductCard"
import { COLORS, LAYOUT, RADIUS, SIZES, USER_ROLE } from "src/constants"
import { getDepartmentCodeFromAddress } from "src/constants/regions"
import type { PopularResponse, PopularScope } from "src/helpers-api/popular"
import api from "src/helpers/api"
import { useUser } from "src/helpers/auth"
import { handleError } from "src/helpers/errors"
import type { ProductEncoded } from "src/models/Product"

// Carrousel des 10 annonces les plus vues (page d'accueil) : du département d'un producteur connecté,
// autour d'un acheteur connecté qui accepte d'être localisé, sinon de toute la France

const CARD_WIDTH = 260
const GAP = 16

const TITLES: Record<PopularScope, string> = {
  france: "Les annonces les plus vues",
  dpt: "Les annonces les plus vues dans votre département",
  near: "Les annonces les plus vues près de chez vous",
}

const Section = styled.section`
  margin: 32px 0;
  h2 {
    margin: 0;
    font-size: ${SIZES.subtitle}px;
    font-weight: 500;
  }
`
const Head = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
`
const Arrows = styled.div`
  display: flex;
  &[hidden] {
    display: none;
  }
  gap: 8px;
  flex-shrink: 0;
  @media (max-width: ${LAYOUT.mobile}px) {
    display: none;
  }
`
const Arrow = styled.button`
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: ${COLORS.white} !important;
  border: 1px solid ${COLORS.border} !important;
  &:hover:not(:disabled) {
    border-color: ${COLORS.green} !important;
    svg {
      fill: ${COLORS.green};
    }
  }
  &:disabled {
    cursor: default;
    opacity: 0.4;
  }
`
const Track = styled.ul`
  display: flex;
  gap: ${GAP}px;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scroll-behavior: smooth;
  list-style: none;
  margin: 0;
  padding: 4px 4px 12px;
  scrollbar-width: thin;
  /* Sur ordinateur, la bande va d'un bord à l'autre de la fenêtre ; les cartes en butée restent alignées sur la
     colonne. --page-width est la largeur de la page sans sa barre de défilement (100vw la compte sous Windows). */
  @media (min-width: ${LAYOUT.mobile + 1}px) {
    margin-inline: calc(50% - var(--page-width, 100vw) / 2);
    padding-inline: calc(var(--page-width, 100vw) / 2 - 50%);
    scroll-padding-inline: calc(var(--page-width, 100vw) / 2 - 50%);
  }
`
const Slide = styled.li`
  flex: 0 0 ${CARD_WIDTH}px;
  scroll-snap-align: start;
  border-radius: ${RADIUS}px;
  overflow: hidden;
  background-color: ${COLORS.white};
  box-shadow: 0px 3px 3px ${COLORS.shadow.light};
`

// Position du navigateur, ou null si refusée, indisponible ou trop lente
const getPosition = () =>
  new Promise<string | null>((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      resolve(null)
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve(`${coords.latitude},${coords.longitude}`),
      () => resolve(null),
      { timeout: 15000, maximumAge: 600000 },
    )
  })

const PopularProducts = () => {
  const { loading, authUser, user } = useUser()
  const [data, setData] = useState<PopularResponse>()
  const [edges, setEdges] = useState({ start: true, end: false })
  const [pageWidth, setPageWidth] = useState<number>()
  const track = useRef<HTMLUListElement>(null)

  // Largeur de la page hors barre de défilement verticale, pour étendre la bande jusqu'aux bords sans débordement
  useEffect(() => {
    const update = () => setPageWidth(document.documentElement.clientWidth)
    update()
    window.addEventListener("resize", update)
    return () => window.removeEventListener("resize", update)
  }, [])

  const role = user?.role
  const address = user?.role === USER_ROLE.PRODUCER ? user.address : undefined
  const ready = !loading && (!authUser || Boolean(user))

  useEffect(() => {
    if (!ready) {
      return
    }
    let cancelled = false
    const load = async () => {
      let params: Record<string, string> | undefined
      if (role === USER_ROLE.PRODUCER) {
        // département complet (« 2A », « 974 ») pour retrouver les annonces de la Corse et de l'outre-mer
        const dpt = getDepartmentCodeFromAddress(address)
        params = dpt ? { dpt } : undefined
      } else if (role === USER_ROLE.BUYER) {
        const ll = await getPosition()
        params = ll ? { ll } : undefined
      }
      const response = await api.get<PopularResponse>("popular", params)
      if (!cancelled) {
        setData(response)
      }
    }
    load().catch(handleError)
    return () => {
      cancelled = true
    }
  }, [ready, role, address])

  const updateEdges = () => {
    const element = track.current
    if (!element) {
      return
    }
    setEdges({
      start: element.scrollLeft <= 1,
      end: element.scrollLeft + element.clientWidth >= element.scrollWidth - 1,
    })
  }

  useEffect(updateEdges, [data, pageWidth])

  if (!data || !data.products.length) {
    return null
  }

  const scroll = (direction: 1 | -1) => () => {
    track.current?.scrollBy({ left: direction * (CARD_WIDTH + GAP), behavior: "smooth" })
  }

  return (
    <Section aria-label={TITLES[data.scope]}>
      <Head>
        <h2>{TITLES[data.scope]}</h2>
        <Arrows hidden={edges.start && edges.end}>
          <Arrow type="button" onClick={scroll(-1)} disabled={edges.start} aria-label="Annonces précédentes">
            <ChevronLeft />
          </Arrow>
          <Arrow type="button" onClick={scroll(1)} disabled={edges.end} aria-label="Annonces suivantes">
            <ChevronRight />
          </Arrow>
        </Arrows>
      </Head>
      <Track
        ref={track}
        onScroll={updateEdges}
        style={pageWidth ? ({ "--page-width": `${pageWidth}px` } as React.CSSProperties) : undefined}
      >
        {data.products.map((product) => (
          <Slide key={product.objectID}>
            <ProductInfos product={product as ProductEncoded} />
          </Slide>
        ))}
      </Track>
    </Section>
  )
}

export default PopularProducts
