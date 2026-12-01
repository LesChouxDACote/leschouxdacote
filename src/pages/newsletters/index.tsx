import styled from "@emotion/styled"
import type { GetServerSideProps } from "next"
import { useEffect, useState } from "react"
import { LinkButton } from "src/components/Button"
import { COLORS, LAYOUT, RADIUS, SIZES } from "src/constants"
import { NEWSLETTER_CAMPAIGNS, type NewsletterAudienceSummary } from "src/constants/newsletters"
import api from "src/helpers/api"
import { useUser } from "src/helpers/auth"
import Layout from "src/layout"
import { Column, Page } from "src/layout/content"

const IntroCard = styled.section`
  background-color: ${COLORS.white};
  border: 1px solid ${COLORS.border};
  border-radius: ${RADIUS}px;
  padding: 24px;
  margin-bottom: 24px;
  h1 {
    margin: 0 0 8px;
  }
  p {
    margin: 0;
  }
`

const List = styled.ul`
  list-style: none;
  padding: 0;
  margin: 0;
`

const Row = styled.li`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  background-color: ${COLORS.white};
  border: 1px solid ${COLORS.border};
  border-left: 4px solid ${COLORS.green};
  border-radius: ${RADIUS}px;
  padding: 16px 20px;
  margin-bottom: 16px;
  h2 {
    margin: 0 0 4px;
    font-size: ${SIZES.subtitle}px;
    color: ${COLORS.green};
  }
  p {
    margin: 2px 0;
    font-size: ${SIZES.small}px;
    color: ${COLORS.muted};
  }
  @media (max-width: ${LAYOUT.mobile}px) {
    flex-direction: column;
    align-items: flex-start;
  }
`

const RowText = styled.div`
  flex: 1;
  min-width: 240px;
`

const Status = styled.p`
  && {
    color: ${COLORS.text};
    font-weight: 600;
  }
`

interface Props {
  isPreview: boolean
}

type StatusMap = Record<string, NewsletterAudienceSummary | "error" | undefined>

const describeStatus = (status: NewsletterAudienceSummary | "error" | undefined) => {
  if (status === undefined) {
    return "Calcul de l'état de l'envoi…"
  }
  if (status === "error") {
    return "État de l'envoi indisponible pour le moment"
  }
  if (status.total === 0) {
    return "Aucun destinataire pour le moment"
  }
  return `${status.alreadySentCount} envoyé${status.alreadySentCount > 1 ? "s" : ""} sur ${status.total}`
}

const NewslettersPage = ({ isPreview }: Props) => {
  const { user } = useUser()
  const [statuses, setStatuses] = useState<StatusMap>({})
  const canSee = isPreview || Boolean(user?.isAdmin)

  useEffect(() => {
    if (!canSee) {
      return
    }
    let cancelled = false
    NEWSLETTER_CAMPAIGNS.forEach((campaign) => {
      api
        .get<NewsletterAudienceSummary>("newsletter-send", { campaign: campaign.id, audience: campaign.audiences[0] })
        .then((data) => {
          if (!cancelled) {
            setStatuses((current) => ({ ...current, [campaign.id]: data }))
          }
        })
        .catch(() => {
          if (!cancelled) {
            setStatuses((current) => ({ ...current, [campaign.id]: "error" }))
          }
        })
    })
    return () => {
      cancelled = true
    }
  }, [canSee])

  return (
    <Layout
      title="Newsletters"
      description="Newsletters envoyées aux utilisateurs des Choux d'à Côté."
      noindex
      fullWidth
    >
      <Page>
        <Column>
          <IntroCard>
            <h1>Newsletters</h1>
            <p>
              Relisez chaque newsletter, envoyez-vous un essai, puis lancez l&apos;envoi. Personne ne reçoit deux fois
              la même newsletter, et les personnes désinscrites sont exclues.
            </p>
          </IntroCard>

          <List>
            {NEWSLETTER_CAMPAIGNS.map((campaign) => (
              <Row key={campaign.id}>
                <RowText>
                  <h2>{campaign.title}</h2>
                  <p>{campaign.description}</p>
                  <p>
                    <strong>Public :</strong> {campaign.audienceLabel}
                  </p>
                  <Status>{describeStatus(statuses[campaign.id])}</Status>
                </RowText>
                <LinkButton href={`/newsletters/${campaign.id}`} $variant="green">
                  Ouvrir
                </LinkButton>
              </Row>
            ))}
          </List>
        </Column>
      </Page>
    </Layout>
  )
}

export const getServerSideProps: GetServerSideProps<Props> = async () => ({
  props: {
    isPreview: Boolean(process.env.MAIL_RELAY_URL),
  },
})

export default NewslettersPage
