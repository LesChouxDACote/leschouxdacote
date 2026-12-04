import styled from "@emotion/styled"
import InfoIcon from "@mui/icons-material/InfoOutlined"
import {
  IconButton,
  Tooltip as MuiTooltip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from "@mui/material"
import type { ChangeEvent } from "react"
import DeleteIcon from "src/assets/delete.svg"
import CustomSwitch from "src/components/CustomSwitch"
import HelpLink from "src/components/HelpLink"
import Link from "src/components/Link"
import { COLORS, RADIUS, SIZES, USER_ROLE } from "src/constants"
import api from "src/helpers/api"
import { useUser } from "src/helpers/auth"
import { getMapsLink, s } from "src/helpers/text"
import Layout from "src/layout"
import type { FollowedProducer } from "src/types/model"

const Container = styled.div`
  padding: 32px 4rem;
  @media (max-width: 900px) {
    padding: 30px 10px;
  }
`
const Title = styled.h1`
  text-align: center;
`
const HelpRow = styled.p`
  text-align: center;
`
const Card = styled.div`
  background-color: ${COLORS.white};
  box-shadow: 5px 5px 20px ${COLORS.shadow.light};
  border-radius: ${RADIUS}px;
  padding: 30px;
  margin-top: 20px;
`
const CardTitle = styled.h2`
  font-weight: bold;
  font-size: ${SIZES.subtitle}px;
`
const Content = styled.div`
  padding: 0 0 16px 0;
  @media (max-width: 900px) {
    padding: 0;
  }
`
const Subtitle = styled.h3`
  color: ${COLORS.muted};
  font-size: ${SIZES.regular}px;
  font-weight: normal;
`
const TableWrapper = styled(TableContainer)`
  margin-top: 50px;
  color: ${COLORS.text};
`
const DeleteButton = styled(IconButton)`
  width: 32px;
  margin-left: 30px;
`
const Tooltip = styled.div`
  display: none;
  position: absolute;
  top: -20px;
  right: 0px;
  width: 300px;
  padding: 5px 10px;
  background-color: ${COLORS.text};
  color: ${COLORS.white};
  font-size: ${SIZES.small}px;
`
const Label = styled.label`
  cursor: pointer;
`
const SettingsList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`
const Setting = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
`
const HelpButton = styled(IconButton)`
  color: ${COLORS.muted};
`

const ALERTS_EXPIRED_HELP =
  "Un e-mail 3 jours avant la fin d'une annonce, un autre le jour où elle n'est plus en ligne, puis une relance une semaine et un mois après si elle n'a pas été remise en ligne. Chaque e-mail permet de la prolonger ou de la remettre en ligne en un clic, pour 1 semaine, 1 mois ou 3 mois, sans vous connecter."
const ALERTS_REPORT_HELP =
  "Un e-mail le 1er de chaque mois avec le nombre de vues de vos annonces, votre nombre d'abonnés et les annonces qui se terminent dans le mois. Si aucune annonce n'est en ligne, il vous propose de remettre les dernières en ligne en un clic."

// Explication d'un réglage : au survol, au clavier, ou d'un appui sur téléphone
const SettingHelp = ({ text }: { text: string }) => (
  <MuiTooltip title={text} enterTouchDelay={0} leaveTouchDelay={8000} arrow>
    <HelpButton size="small">
      <InfoIcon fontSize="small" />
    </HelpButton>
  </MuiTooltip>
)

interface TableItem extends FollowedProducer {
  uid: string
}

const sortByName = (left: TableItem, right: TableItem) => {
  if (!left.name) {
    return -2
  }
  if (!right.name) {
    return 2
  }
  return left.name.toLowerCase() > right.name.toLowerCase() ? 1 : -1
}

const AlertsPage = () => {
  const { user, toggleFollow, toggleEmailAlert } = useUser()

  const numFollowedProducers = user?.followedProducers ? Object.keys(user.followedProducers).length : 0

  const items: TableItem[] = user?.followedProducers
    ? Object.keys(user.followedProducers).map((uid) => ({
        uid,
        ...user.followedProducers[uid],
      }))
    : []

  items.sort(sortByName)

  const handleAlertsExpired = async (_: ChangeEvent<HTMLInputElement>, checked: boolean) => {
    await api.post("alerts", { type: "expired", value: checked })
  }
  const handleAlertsReport = async (_: ChangeEvent<HTMLInputElement>, checked: boolean) => {
    await api.post("alerts", { type: "report", value: checked })
  }

  return (
    <Layout title="Mes alertes" noindex fullWidth>
      <Container>
        <Title>Mes alertes utilisateur</Title>
        <HelpRow>
          <HelpLink slug="favoris-et-alertes" />
        </HelpRow>
        <Card>
          <CardTitle>Liste des producteurs favoris</CardTitle>
          <Content>
            <Subtitle>
              Vous avez {numFollowedProducers} producteur{s(numFollowedProducers)} artisan{s(numFollowedProducers)} en
              favoris
            </Subtitle>
            {numFollowedProducers > 0 && (
              <TableWrapper>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Producteur</TableCell>
                      <TableCell>Adresse</TableCell>
                      <TableCell align="right">Alertes pour les nouvelles annonces</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {items.map((item) => (
                      <TableRow key={item.uid}>
                        <TableCell>
                          <Link href={`/producteur/${item.uid}`}>{item.name}</Link>
                        </TableCell>
                        <TableCell>
                          <a href={getMapsLink(item)} target="_blank" rel="noopener">
                            {item.address}
                          </a>
                        </TableCell>
                        <TableCell align="right">
                          <CustomSwitch
                            defaultChecked={item.emailAlert}
                            onChange={() => toggleEmailAlert(item.uid, !item.emailAlert)}
                          />
                          <Tooltip>
                            {item.emailAlert
                              ? "Ne plus recevoir d'email lors des annonces de ce producteur"
                              : "Recevoir un email des annonces de ce producteur"}
                          </Tooltip>
                          <DeleteButton onClick={() => toggleFollow(item.uid, false)}>
                            <DeleteIcon />
                          </DeleteButton>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableWrapper>
            )}
          </Content>
        </Card>
      </Container>
      {user?.role === USER_ROLE.PRODUCER && (
        <Container>
          <Title>Mes alertes producteur</Title>
          <Card>
            <SettingsList>
              <Setting>
                <Label>
                  <CustomSwitch defaultChecked={user.alertsExpired !== false} onChange={handleAlertsExpired} />
                  Recevoir des alertes avant et après la fin de mes annonces
                </Label>
                <SettingHelp text={ALERTS_EXPIRED_HELP} />
              </Setting>
              <Setting>
                <Label>
                  <CustomSwitch defaultChecked={user.alertsReport !== false} onChange={handleAlertsReport} />
                  Recevoir mon bilan mensuel
                </Label>
                <SettingHelp text={ALERTS_REPORT_HELP} />
              </Setting>
            </SettingsList>
          </Card>
        </Container>
      )}
    </Layout>
  )
}

export default AlertsPage
