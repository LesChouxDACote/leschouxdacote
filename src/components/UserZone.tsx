import { css } from "@emotion/react"
import styled from "@emotion/styled"
import DownIcon from "src/assets/down.svg"
import { Button } from "src/components/Button"
import Link, { ButtonLink } from "src/components/Link"
import Loader from "src/components/Loader"
import { COLORS, USER_ROLE } from "src/constants"
import { useUser } from "src/helpers/auth"
import { useMenu } from "src/helpers/menu"
import { ellipsis } from "src/helpers/text"
import { getName } from "src/helpers/user"

const Name = styled.span`
  min-width: 100px;
  display: inline-block;
`
const Dropdown = styled.div`
  svg {
    vertical-align: middle;
    margin: -7px -5px -6px 2px;
    fill: ${COLORS.text};
  }
  position: relative;
`
const Placeholder = styled(Button)`
  visibility: hidden;
`
const ProducerButton = styled(Button)<{ $open: boolean }>`
  position: absolute;
  top: 0;
  left: 0;
  overflow: hidden;
  background-color: ${({ $open }) => ($open ? COLORS.odd : "initial")};
`
const Menu = styled.div`
  margin: 8px -16px -8px;
  background-color: ${COLORS.white};
  border-top: 1px solid ${COLORS.border};
`
const entryCss = css`
  display: block;
  border: none;
  padding: 8px 16px;
  width: 100%;
  text-align: left;
  background-color: transparent;
  color: ${COLORS.text};
  transition:
    background-color 150ms,
    color 150ms;
  &:hover {
    background-color: ${COLORS.green};
    color: ${COLORS.white};
  }
`

const Entry = styled(Link)`
  ${entryCss}
`

const SectionTitle = styled.div`
  padding: 8px 16px 4px;
  border-top: 1px solid ${COLORS.border};
  color: ${COLORS.muted};
  font-size: 0.85em;
  font-weight: 500;
  text-transform: uppercase;
  text-align: left;
`

const Logout = styled.a`
  ${entryCss}
  border-top: 1px solid ${COLORS.border};
`

const UserZone = () => {
  const { loading, authUser, user, signout } = useUser()
  const { ref, open, setOpen } = useMenu()

  if (loading || (authUser && !user)) {
    return <Loader />
  }

  const title = (
    <Name>
      {ellipsis(getName(user))} <DownIcon />
    </Name>
  )

  if (!authUser) {
    return <ButtonLink href="/connexion">Se connecter</ButtonLink>
  }

  return (
    <Dropdown ref={ref}>
      <Placeholder>{title}</Placeholder>
      <ProducerButton $variant="white" onClick={() => setOpen(!open)} $open={open} aria-label="Mon compte">
        {title}
        {open && (
          <Menu>
            {user?.role === USER_ROLE.PRODUCER && <Entry href="/compte/producteur/annonces">Mes annonces</Entry>}
            <Entry href="/compte/reservations">Mes réservations</Entry>
            <Entry href="/compte/profil">Mon profil</Entry>
            <Entry href="/compte/alertes">Mes alertes</Entry>
            {user?.isAdmin && (
              <>
                <SectionTitle>Admin</SectionTitle>
                <Entry href="/tableau-de-bord">Tableau de bord</Entry>
                <Entry href="/plan-de-communication">Plan de communication</Entry>
                <Entry href="/newsletters">Newsletters</Entry>
                <Entry href="/csv-export">Export des CSVs</Entry>
                <Entry href="/harmonisation-tags">Harmonisation des tags</Entry>
              </>
            )}
            <Logout onClick={signout}>Se déconnecter</Logout>
          </Menu>
        )}
      </ProducerButton>
    </Dropdown>
  )
}

export default UserZone
