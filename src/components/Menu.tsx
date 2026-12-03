import styled from "@emotion/styled"
import AddCircleIcon from "@mui/icons-material/AddCircle"
import CampaignIcon from "@mui/icons-material/Campaign"
import CollectionsIcon from "@mui/icons-material/Collections"
import DashboardIcon from "@mui/icons-material/Dashboard"
import EventNoteIcon from "@mui/icons-material/EventNote"
import FileDownloadIcon from "@mui/icons-material/FileDownload"
import LocalOfferIcon from "@mui/icons-material/LocalOffer"
import LoginIcon from "@mui/icons-material/Login"
import LogoutIcon from "@mui/icons-material/Logout"
import MailIcon from "@mui/icons-material/Mail"
import PersonIcon from "@mui/icons-material/Person"
import Divider from "@mui/material/Divider"
import List from "@mui/material/List"
import ListItemButton from "@mui/material/ListItemButton"
import ListItemText from "@mui/material/ListItemText"
import NextLink from "next/link"
import { useRouter } from "next/router"
import { transparentize } from "polished"
import { FC } from "react"
import Loader from "src/components/Loader"
import { RegionsList } from "src/components/RegionsMenu"
import { COLORS, SIZES, USER_ROLE } from "src/constants"
import { useUser } from "src/helpers/auth"
import { getName } from "src/helpers/user"

const Container = styled.nav`
  width: 300px;
  max-width: 80vw;
  background-color: ${COLORS.text};
  height: 100%;
  color: ${COLORS.white};
  h1 {
    margin: 24px 16px 24px;
    font-weight: normal;
    font-size: ${SIZES.subtitle}px;
  }
  h2 {
    margin: -18px 16px 24px;
    font-weight: 300;
    font-size: ${SIZES.regular}px;
  }
  svg {
    fill: ${COLORS.white};
    margin-right: 20px;
  }
  hr {
    border-color: ${COLORS.muted};
  }
  .Mui-selected {
    background-color: ${transparentize(0.9, COLORS.white)};
    color: ${COLORS.white};
    font-weight: 500;
    svg {
      fill: ${COLORS.white};
    }
    &:hover {
      background-color: ${transparentize(0.8, COLORS.white)};
    }
  }
`
const AdminTitle = styled.div`
  padding: 8px 16px 0;
  color: ${COLORS.muted};
  font-size: ${SIZES.small}px;
  font-weight: 500;
  text-transform: uppercase;
`
const Center = styled.div`
  text-align: center;
  margin-top: 20vh;
`

interface LinkProps {
  href: string
  children: React.ReactNode
}
const ListItemLink: FC<LinkProps> = ({ href, children }) => {
  const { pathname } = useRouter()

  return (
    <ListItemButton component={NextLink} href={href} selected={pathname === href}>
      {children}
    </ListItemButton>
  )
}

const Menu = () => {
  const { loading, authUser, user, signout } = useUser()
  const { pathname } = useRouter()
  const isHome = pathname === "/"

  if (loading || (authUser && !user)) {
    return (
      <Container>
        <Center>
          <Loader />
        </Center>
      </Container>
    )
  }

  return (
    <Container>
      <h1>Les Choux d’à Côté</h1>
      {user && <h2>{getName(user)}</h2>}
      <Divider />
      <List>
        {user?.role !== USER_ROLE.BUYER && (
          <ListItemLink href="/compte/producteur/annonce">
            <AddCircleIcon />
            <ListItemText>Créer une annonce</ListItemText>
          </ListItemLink>
        )}

        {authUser && (
          <>
            {user?.role === USER_ROLE.PRODUCER && (
              <ListItemLink href="/compte/producteur/annonces">
                <CollectionsIcon />
                <ListItemText>Mes annonces</ListItemText>
              </ListItemLink>
            )}
            <ListItemLink href="/compte/reservations">
              <EventNoteIcon />
              <ListItemText>Mes réservations</ListItemText>
            </ListItemLink>
            <ListItemLink href="/compte/profil">
              <PersonIcon />
              <ListItemText>Mon profil</ListItemText>
            </ListItemLink>
            <ListItemLink href="/compte/alertes">
              <PersonIcon />
              <ListItemText>Mes alertes</ListItemText>
            </ListItemLink>
          </>
        )}
      </List>
      {user?.isAdmin && (
        <>
          <Divider />
          <List subheader={<AdminTitle>Admin</AdminTitle>}>
            <ListItemLink href="/tableau-de-bord">
              <DashboardIcon />
              <ListItemText>Tableau de bord</ListItemText>
            </ListItemLink>
            <ListItemLink href="/plan-de-communication">
              <CampaignIcon />
              <ListItemText>Plan de communication</ListItemText>
            </ListItemLink>
            <ListItemLink href="/newsletters">
              <MailIcon />
              <ListItemText>Newsletters</ListItemText>
            </ListItemLink>
            <ListItemLink href="/csv-export">
              <FileDownloadIcon />
              <ListItemText>Export des CSVs</ListItemText>
            </ListItemLink>
            <ListItemLink href="/harmonisation-tags">
              <LocalOfferIcon />
              <ListItemText>Harmonisation des tags</ListItemText>
            </ListItemLink>
          </List>
        </>
      )}
      {isHome && (
        <>
          <Divider />
          <AdminTitle>Régions</AdminTitle>
          <RegionsList />
        </>
      )}
      <Divider />
      <List>
        {authUser ? (
          <ListItemButton onClick={signout}>
            <LogoutIcon />
            <ListItemText>Se déconnecter</ListItemText>
          </ListItemButton>
        ) : (
          <ListItemLink href="/connexion">
            <LoginIcon />
            <ListItemText>Se connecter</ListItemText>
          </ListItemLink>
        )}
      </List>
    </Container>
  )
}

export default Menu
