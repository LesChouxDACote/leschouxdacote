import styled from "@emotion/styled"
import ExpandLess from "@mui/icons-material/ExpandLess"
import ExpandMore from "@mui/icons-material/ExpandMore"
import Collapse from "@mui/material/Collapse"
import List from "@mui/material/List"
import ListItemButton from "@mui/material/ListItemButton"
import ListItemText from "@mui/material/ListItemText"
import NextLink from "next/link"
import { useRouter } from "next/router"
import { useEffect, useRef, useState } from "react"
import { COLORS, LAYOUT, RADIUS, SIZES } from "src/constants"
import { getDepartmentSearchQuery, REGIONS, type RegionProduct } from "src/constants/regions"

// Menu des régions de la page d'accueil : une région ouvre ses départements, un département ouvre la recherche

const Nav = styled.nav`
  position: relative;
  @media (max-width: ${LAYOUT.mobile}px) {
    display: none;
  }
`
// 14 régions : deux lignes de 7
const Row = styled.ul`
  display: grid;
  grid-template-columns: repeat(7, auto);
  justify-content: center;
  gap: 0 4px;
  list-style: none;
  margin: 0;
  padding: 4px 32px;
`
const RegionButton = styled.button<{ $open: boolean }>`
  padding: 6px 10px;
  font-size: ${SIZES.small}px;
  font-weight: ${({ $open }) => ($open ? 500 : 400)};
  color: ${({ $open }) => ($open ? COLORS.green : COLORS.text)};
  border-bottom: 2px solid ${({ $open }) => ($open ? COLORS.green : "transparent")} !important;
  white-space: nowrap;
  &:hover {
    color: ${COLORS.green};
  }
`
const Panel = styled.div`
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  background-color: ${COLORS.white};
  box-shadow: 0px 6px 6px ${COLORS.shadow.light};
  border-top: 1px solid ${COLORS.border};
  padding: 16px 32px 24px;
`
const PanelInner = styled.div`
  max-width: ${LAYOUT.maxWidth}px;
  margin: 0 auto;
  h2 {
    margin: 0 0 12px;
    font-size: ${SIZES.regular}px;
    font-weight: 500;
    color: ${COLORS.green};
  }
`
const Departments = styled.ul`
  column-count: 4;
  column-gap: 24px;
  list-style: none;
  margin: 0;
  padding: 0;
  @media (max-width: ${LAYOUT.tablet}px) {
    column-count: 3;
  }
  li {
    break-inside: avoid;
  }
  a {
    display: block;
    padding: 4px 8px;
    border-radius: ${RADIUS}px;
    &:hover {
      background-color: ${COLORS.background.success};
      color: ${COLORS.green};
    }
  }
`
const Code = styled.span`
  color: ${COLORS.muted};
  margin-left: 4px;
`
const ProductEmoji = styled.span`
  display: inline-block;
  margin-right: 6px;
  font-size: 1.1em;
  line-height: 1;
`

// Produit typique d'une région, son nom au survol
const Product = ({ product }: { product: RegionProduct }) => (
  <ProductEmoji aria-hidden title={product.label}>
    {product.emoji}
  </ProductEmoji>
)

const useCloseOnRouteChange = (close: () => void) => {
  const { events } = useRouter()
  useEffect(() => {
    events.on("routeChangeStart", close)
    return () => events.off("routeChangeStart", close)
  }, [events, close])
}

const RegionsMenu = () => {
  const [open, setOpen] = useState<string | null>(null)
  const ref = useRef<HTMLElement>(null)

  const close = useRef(() => setOpen(null)).current
  useCloseOnRouteChange(close)

  useEffect(() => {
    if (!open) {
      return
    }
    const handleClickAway = ({ target }: MouseEvent | TouchEvent) => {
      if (ref.current && target && !ref.current.contains(target as Node)) {
        setOpen(null)
      }
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(null)
      }
    }
    document.addEventListener("click", handleClickAway)
    document.addEventListener("touchstart", handleClickAway)
    document.addEventListener("keydown", handleKey)
    return () => {
      document.removeEventListener("click", handleClickAway)
      document.removeEventListener("touchstart", handleClickAway)
      document.removeEventListener("keydown", handleKey)
    }
  }, [open])

  // Hauteur réelle de la ligne des régions (une ou deux lignes selon la largeur), pour décaler le contenu
  // de la page sous le header fixe (cf. --regions-height dans src/layout)
  useEffect(() => {
    const element = ref.current
    if (!element || typeof ResizeObserver === "undefined") {
      return
    }
    const root = document.documentElement
    const observer = new ResizeObserver(() => {
      root.style.setProperty("--regions-height", `${element.offsetHeight}px`)
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      root.style.removeProperty("--regions-height")
    }
  }, [])

  const region = REGIONS.find(({ name }) => name === open)

  return (
    <Nav ref={ref} aria-label="Régions">
      <Row>
        {REGIONS.map(({ name, product }) => (
          <li key={name}>
            <RegionButton
              type="button"
              $open={open === name}
              aria-expanded={open === name}
              onClick={() => setOpen(open === name ? null : name)}
            >
              <Product product={product} />
              {name}
            </RegionButton>
          </li>
        ))}
      </Row>
      {region && (
        <Panel>
          <PanelInner>
            <h2>
              <Product product={region.product} />
              {region.name}
            </h2>
            <Departments>
              {region.departments.map((department) => (
                <li key={department.code}>
                  <NextLink href={{ pathname: "/recherche", query: getDepartmentSearchQuery(department) }}>
                    {department.name}
                    <Code>({department.code})</Code>
                  </NextLink>
                </li>
              ))}
            </Departments>
          </PanelInner>
        </Panel>
      )}
    </Nav>
  )
}

// Variante pliable pour le menu mobile (tiroir) : une région, puis ses départements
export const RegionsList = () => {
  const [open, setOpen] = useState<string | null>(null)

  return (
    <List dense>
      {REGIONS.map(({ name, product, departments }) => (
        <li key={name}>
          <ListItemButton onClick={() => setOpen(open === name ? null : name)} aria-expanded={open === name}>
            <ListItemText>
              <Product product={product} />
              {name}
            </ListItemText>
            {open === name ? <ExpandLess /> : <ExpandMore />}
          </ListItemButton>
          <Collapse in={open === name} unmountOnExit>
            <List dense disablePadding>
              {departments.map((department) => (
                <ListItemButton
                  key={department.code}
                  component={NextLink}
                  href={{ pathname: "/recherche", query: getDepartmentSearchQuery(department) }}
                  sx={{ pl: 4 }}
                >
                  <ListItemText>
                    {department.name} ({department.code})
                  </ListItemText>
                </ListItemButton>
              ))}
            </List>
          </Collapse>
        </li>
      ))}
    </List>
  )
}

export default RegionsMenu
