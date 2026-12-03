import styled from "@emotion/styled"
import { FC } from "react"
import { Loading } from "src/components/Loader"
import SEO, { SEOProps } from "src/components/Seo"
import { LAYOUT } from "src/constants"
import { useUser } from "src/helpers/auth"
import Footer from "./footer"
import Header from "./header"

const Empty = styled.div`
  min-height: 100vh;
  padding-top: var(--header-height);
  position: relative;
`
const Background = styled(Empty)`
  background-image: url("/background.svg");
  background-repeat: no-repeat;
  background-position: bottom center;
  background-size: contain;
  @media (max-width: ${LAYOUT.mobile}px) {
    background-size: 180%;
  }
  @media (orientation: portrait) and (max-height: 700px) {
    background-size: 120%;
  }
`

const MainColumn = styled.main`
  max-width: ${LAYOUT.maxWidth}px;
  margin: 0 auto;
  padding: 32px;
  @media (max-width: ${LAYOUT.mobile}px) {
    padding: 24px;
  }
`

// Page avec le menu des régions sous le header (accueil) : le contenu descend d'autant, sauf en mobile
// où le menu passe dans le tiroir. La hauteur réelle est posée par RegionsMenu, 76px (deux lignes) par défaut.
const WithRegions = styled(Empty)`
  padding-top: calc(var(--header-height) + var(--regions-height, 76px));
  @media (max-width: ${LAYOUT.mobile}px) {
    padding-top: var(--header-height);
  }
`

interface Props {
  bgImage?: boolean
  fullWidth?: boolean
  loading?: boolean
  regionsMenu?: boolean
  children: React.ReactNode
}

const Layout: FC<Props & SEOProps> = ({ bgImage, fullWidth, loading, regionsMenu, children, ...props }) => {
  const { wait } = useUser()

  const Container = bgImage ? Background : regionsMenu ? WithRegions : Empty
  const Main = fullWidth ? "main" : MainColumn

  return (
    <>
      <SEO {...props} />
      <Header regionsMenu={regionsMenu} />
      <Container>
        <Main>{loading || wait ? <Loading /> : children}</Main>
      </Container>
      <Footer />
    </>
  )
}

export default Layout
