import styled from "@emotion/styled"
import MenuIcon from "@mui/icons-material/Menu"
import SearchIcon from "@mui/icons-material/Search"
import IconButton from "@mui/material/IconButton"
import SwipeableDrawer from "@mui/material/SwipeableDrawer"
import { useRouter } from "next/router"
import { mix } from "polished"
import { useEffect, useState } from "react"
import LogoSvg from "src/assets/logo.svg"
import Link, { ButtonLink } from "src/components/Link"
import Menu from "src/components/Menu"
import RegionsMenu from "src/components/RegionsMenu"
import SearchBar from "src/components/SearchBar"
import UserZone from "src/components/UserZone"
import { COLORS, LAYOUT, SIZES, USER_ROLE } from "src/constants"
import { useUser } from "src/helpers/auth"

// Accueil ($green) : même vert pâle que le fond des pages d'aide (COLORS.background.success), rendu opaque
// pour que la page ne transparaisse pas sous le header fixe
const Container = styled.header<{ $green?: boolean }>`
  position: fixed;
  top: 0;
  width: 100%;
  z-index: 100;
  background-color: ${({ $green }) => ($green ? mix(0.1, COLORS.green, COLORS.white) : COLORS.white)};
  box-shadow: 0px 3px 3px ${COLORS.shadow.light};
`
const Content = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  height: var(--header-height);
`
// Au-dessus du menu des régions (rendu après, sur l'accueil) : le menu du compte et les suggestions de recherche
// qui en débordent restent devant la ligne des régions et reçoivent les clics
const Desktop = styled(Content)`
  position: relative;
  z-index: 2;
  padding: 0 32px;
  @media (max-width: ${LAYOUT.mobile}px) {
    display: none;
  }
`
const Mobile = styled(Content)`
  padding: 0 16px;
  background-color: ${COLORS.green};
  color: ${COLORS.white};
  a {
    padding: 8px 10px;
    display: block;
    font-size: ${SIZES.subtitle}px;
    font-weight: 400;
  }
  svg {
    fill: ${COLORS.white};
    vertical-align: middle;
    width: 28px;
    height: 28px;
  }
  @media (min-width: ${LAYOUT.mobile}px) {
    display: none;
  }
`
const Spacer = styled.div`
  flex: 1;
`
const Logo = styled(LogoSvg)`
  height: 45px;
  margin-left: -8px;
  display: block;
  @media (max-width: ${LAYOUT.mobile}px) {
    height: 30px;
  }
`
const Middle = styled.div`
  flex: 1;
  display: flex;
  justify-content: center;
  > a {
    margin: 0 36px;
  }
  form {
    width: calc(35vw + 180px);
    max-width: 100%;
    @media (max-width: ${LAYOUT.tablet}px) {
      display: none;
    }
  }
`
const Cta = styled(ButtonLink)`
  margin-right: 16px;
`

const ENV = process.env.NEXT_PUBLIC_VERCEL_ENV || "development"

const EnvLabel = styled.span`
  margin-left: 16px;
  color: ${COLORS.muted};
  font-size: ${SIZES.small}px;
`

interface Props {
  // Page d'accueil : logo, recherche et menu des régions dans le header
  regionsMenu?: boolean
}

const Header = ({ regionsMenu }: Props) => {
  const { pathname, events } = useRouter()
  const [openMenu, setOpen] = useState(false)
  const { user } = useUser()

  const isHome = pathname === "/"

  useEffect(() => {
    const handleChange = () => setOpen(false)
    events.on("routeChangeStart", handleChange)
    return () => events.off("routeChangeStart", handleChange)
  }, [events])

  return (
    <Container $green={regionsMenu}>
      <Desktop>
        {isHome && !regionsMenu ? (
          <Spacer>{ENV !== "production" ? ENV : null}</Spacer>
        ) : (
          <>
            <Link href="/">
              <Logo />
            </Link>
            {isHome && ENV !== "production" && <EnvLabel>{ENV}</EnvLabel>}
            <Middle>
              <SearchBar compact />
            </Middle>
          </>
        )}
        {user?.role === USER_ROLE.PRODUCER && (
          <Cta href="/compte/producteur/annonce" $variant="green">
            Créer une annonce
          </Cta>
        )}

        <UserZone />
      </Desktop>
      {regionsMenu && <RegionsMenu />}
      <Mobile>
        <IconButton onClick={() => setOpen(!openMenu)}>
          <MenuIcon titleAccess="Menu" />
        </IconButton>
        <Link href="/">Les Choux d’à Côté</Link>
        <Link href="/">
          <SearchIcon titleAccess="Recherche" />
        </Link>
        <SwipeableDrawer open={openMenu} onOpen={() => setOpen(true)} onClose={() => setOpen(false)}>
          <Menu />
        </SwipeableDrawer>
      </Mobile>
    </Container>
  )
}

export default Header
