import type { SearchParamsObject } from "@algolia/client-search"
import styled from "@emotion/styled"
import MapIcon from "@mui/icons-material/Map"
import ListIcon from "@mui/icons-material/ViewList"
import Fab from "@mui/material/Fab"
import { useRouter } from "next/router"
import { useEffect, useState } from "react"
import ResultsList from "src/components/ResultsList"
import ResultsMap from "src/components/ResultsMap"
import { COLORS, SEARCH_RADIUS } from "src/constants"
import { productsIndex } from "src/helpers/algolia"
import { handleError } from "src/helpers/errors"
import { HoverProvider } from "src/helpers/hover"
import { getSiteUrl } from "src/helpers/url"
import Layout from "src/layout"
import { ProductEncoded } from "src/models/Product"

const Row = styled.div`
  display: flex;
`
const LeftCol = styled.div`
  max-width: 840px;
  width: 100%;
`
const RightCol = styled.div`
  flex: 1;
`
const MobileSwitches = styled.div`
  position: absolute;
  right: 12px;
  top: calc(var(--header-height) + 12px);
  z-index: 10;
  .MuiFab-root {
    background-color: ${COLORS.white};
  }
  svg {
    fill: ${COLORS.text};
    margin-right: 2px;
  }
`

const getOptions = (radius: number, latlng?: string, bio?: "1") => {
  const options: Mutable<SearchParamsObject> = {
    // numericFilters: `expires > ${Date.now()}`,
  }
  if (latlng) {
    options.aroundLatLng = latlng
    options.aroundRadius = radius
  }
  if (bio) {
    options.facetFilters = ["bio:true"]
  }
  return options
}

const SearchPage = () => {
  const { query, isReady } = useRouter()
  const [view, setView] = useState<"list" | "map" | "both">("list")
  const [results, setResults] = useState<ProductEncoded[]>()
  const { what, ll, r, type, bio } = query as SearchQuery

  const radius = Number(r) || SEARCH_RADIUS[type || "dpt"]

  useEffect(() => {
    if (window.innerWidth > 1000) {
      setView("both")
    }
  }, [])

  useEffect(() => {
    if (!isReady) {
      return
    }
    productsIndex
      .search<ProductEncoded>(what || "", getOptions(radius, ll, bio))
      .then(({ hits }) => setResults(hits))
      .catch(handleError)
  }, [isReady, what, radius, ll, bio])

  return (
    <Layout title="Recherche" canonical={`${getSiteUrl()}/recherche`} fullWidth loading={!results}>
      <HoverProvider>
        {view !== "both" && (
          <MobileSwitches>
            {view === "list" && (
              <Fab variant="extended" size="small" onClick={() => setView("map")}>
                <MapIcon />
                Carte
              </Fab>
            )}
            {view === "map" && (
              <Fab variant="extended" size="small" onClick={() => setView("list")}>
                <ListIcon />
                Liste
              </Fab>
            )}
          </MobileSwitches>
        )}
        <Row>
          {view !== "map" && (
            <LeftCol>
              <ResultsList products={results as ProductEncoded[]} />
            </LeftCol>
          )}
          {view !== "list" && (
            <RightCol>
              <ResultsMap products={results as ProductEncoded[]} />
            </RightCol>
          )}
        </Row>
      </HoverProvider>
    </Layout>
  )
}

export default SearchPage
