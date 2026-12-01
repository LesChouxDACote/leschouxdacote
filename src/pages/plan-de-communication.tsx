import styled from "@emotion/styled"
import { useEffect, useMemo, useRef, useState } from "react"
import { Button, LinkButton } from "src/components/Button"
import SocialVisual from "src/components/SocialVisual"
import { COLORS, LAYOUT, RADIUS, SIZES } from "src/constants"
import { ARTICLE_PATH, COMMUNICATION_SCHEDULE, DEFAULT_SITE_URL, getSocialPosts } from "src/constants/communication"
import Layout from "src/layout"
import { Column, Page } from "src/layout/content"

const IntroCard = styled.section`
  background-color: ${COLORS.white};
  border: 1px solid ${COLORS.border};
  border-radius: ${RADIUS}px;
  padding: 24px;
  margin-bottom: 32px;
  h1 {
    margin: 0 0 8px;
  }
  p {
    margin: 0 0 16px;
  }
`

const ActionRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
`

const SectionTitle = styled.h2`
  margin: 40px 0 16px;
  font-size: ${SIZES.subtitle}px;
  color: ${COLORS.text};
`

const ScheduleGrid = styled.ol`
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
  @media (max-width: ${LAYOUT.mobile}px) {
    grid-template-columns: 1fr;
  }
`

const ScheduleCard = styled.li`
  background-color: ${COLORS.white};
  border: 1px solid ${COLORS.border};
  border-left: 4px solid ${COLORS.green};
  border-radius: ${RADIUS}px;
  padding: 16px 20px;
`

const ScheduleHeader = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
`

const DayBadge = styled.span`
  font-weight: 700;
  color: ${COLORS.green};
`

const ChannelBadge = styled.span`
  font-size: ${SIZES.small}px;
  color: ${COLORS.muted};
  background-color: ${COLORS.odd};
  padding: 2px 8px;
  border-radius: ${RADIUS}px;
`

const SmallMeta = styled.p`
  margin: 4px 0 0;
  font-size: ${SIZES.small}px;
  color: ${COLORS.muted};
`

const Card = styled.section`
  background-color: ${COLORS.white};
  border: 1px solid ${COLORS.border};
  border-radius: ${RADIUS}px;
  padding: 24px;
  margin-bottom: 24px;
`

const CardHeader = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 12px;
  h3 {
    margin: 0;
    color: ${COLORS.green};
    font-size: ${SIZES.subtitle}px;
  }
`

const InfoList = styled.div`
  background-color: ${COLORS.odd};
  border-radius: ${RADIUS}px;
  padding: 12px 16px;
  margin-bottom: 16px;
  font-size: ${SIZES.small}px;
  p {
    margin: 4px 0;
  }
`

const VisualsBlock = styled.div`
  margin-bottom: 16px;
  h4 {
    margin: 0 0 12px;
    font-size: ${SIZES.regular}px;
    color: ${COLORS.text};
  }
`

// Carrés côte à côte par deux ; une image horizontale seule occupe toute la largeur
const VisualsGrid = styled.div<{ $square: boolean }>`
  display: grid;
  grid-template-columns: ${({ $square }) => ($square ? "repeat(2, 1fr)" : "minmax(0, 720px)")};
  gap: 16px;
  @media (max-width: ${LAYOUT.mobile}px) {
    grid-template-columns: 1fr;
  }
`

const VariantBlock = styled.div`
  border: 1px solid ${COLORS.border};
  border-radius: ${RADIUS}px;
  margin-top: 16px;
  overflow: hidden;
`

const VariantHeader = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  background-color: ${COLORS.odd};
  border-bottom: 1px solid ${COLORS.border};
  font-weight: 600;
`

const CopyText = styled.pre`
  margin: 0;
  padding: 16px;
  font-family: inherit;
  font-size: ${SIZES.regular}px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
  background-color: ${COLORS.white};
`

const copyTextToClipboard = async (value: string) => {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value)
    return
  }

  const textarea = document.createElement("textarea")
  textarea.value = value
  textarea.setAttribute("readonly", "")
  textarea.style.position = "fixed"
  textarea.style.opacity = "0"
  document.body.appendChild(textarea)
  textarea.select()
  document.execCommand("copy")
  textarea.remove()
}

const CommunicationPlanPage = () => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const copyTimerRef = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current)
      }
    },
    [],
  )

  const socialPosts = useMemo(() => getSocialPosts(DEFAULT_SITE_URL), [])
  const articlePublicUrl = `${DEFAULT_SITE_URL}${ARTICLE_PATH}`

  const handleCopy = async (key: string, value: string) => {
    try {
      await copyTextToClipboard(value)
      setCopiedKey(key)
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current)
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 2000)
    } catch {
      setCopiedKey(null)
    }
  }

  return (
    <Layout
      title="Plan de communication"
      description="Plan de communication et publications réseaux sociaux pour le lancement de la réservation sur Les Choux d'à Côté."
      noindex
      fullWidth
    >
      <Page>
        <Column>
          <IntroCard>
            <h1>Plan de communication — Lancement de la réservation</h1>
            <p>
              Cette page dédiée (réservée aux administrateurs et non indexée par les moteurs de recherche) regroupe
              votre calendrier de diffusion sur une semaine et les textes prêts à copier pour Facebook, Instagram, X et
              LinkedIn. Les newsletters se relisent et s&apos;envoient depuis la page « Newsletters ».
            </p>
            <ActionRow>
              <LinkButton href={ARTICLE_PATH} $variant="green">
                Lire l&apos;article Actualité à partager
              </LinkButton>
              <Button type="button" onClick={() => handleCopy("article-url", articlePublicUrl)}>
                {copiedKey === "article-url" ? "Lien copié !" : "Copier le lien public de l'article"}
              </Button>
              <LinkButton href="/newsletters">Voir les newsletters</LinkButton>
            </ActionRow>
          </IntroCard>

          <SectionTitle>1. Calendrier de publication (sur une semaine)</SectionTitle>
          <ScheduleGrid>
            {COMMUNICATION_SCHEDULE.map((step) => (
              <ScheduleCard key={step.day}>
                <ScheduleHeader>
                  <DayBadge>{step.day}</DayBadge>
                  <ChannelBadge>{step.channel}</ChannelBadge>
                </ScheduleHeader>
                <p style={{ margin: "0 0 6px" }}>{step.goal}</p>
                <SmallMeta>
                  <strong>Public :</strong> {step.audience}
                </SmallMeta>
                <SmallMeta>
                  <strong>Conseil :</strong> {step.tip}
                </SmallMeta>
              </ScheduleCard>
            ))}
          </ScheduleGrid>

          <SectionTitle>2. Publications pour les réseaux sociaux</SectionTitle>
          {socialPosts.map((post) => (
            <Card key={post.id}>
              <CardHeader>
                <h3>{post.channel}</h3>
                <ChannelBadge>{post.audience}</ChannelBadge>
              </CardHeader>
              <InfoList>
                <p>
                  <strong>Angle :</strong> {post.angle}
                </p>
                <p>
                  <strong>Idée de visuel :</strong> {post.visualIdea}
                </p>
                {post.hashtags && (
                  <p>
                    <strong>Mots-dièse suggérés :</strong> {post.hashtags}
                  </p>
                )}
              </InfoList>
              {post.visuals && post.visuals.length > 0 && (
                <VisualsBlock>
                  <h4>Visuels à télécharger</h4>
                  <VisualsGrid $square={post.visuals[0].width === post.visuals[0].height}>
                    {post.visuals.map((visual) => (
                      <SocialVisual key={visual.id} visual={visual} />
                    ))}
                  </VisualsGrid>
                </VisualsBlock>
              )}
              {post.variants.map((variant) => (
                <VariantBlock key={variant.id}>
                  <VariantHeader>
                    <span>{variant.label}</span>
                    <Button type="button" $variant="green" onClick={() => handleCopy(variant.id, variant.text)}>
                      {copiedKey === variant.id ? "Copié !" : "Copier le texte"}
                    </Button>
                  </VariantHeader>
                  <CopyText>{variant.text}</CopyText>
                </VariantBlock>
              ))}
            </Card>
          ))}
        </Column>
      </Page>
    </Layout>
  )
}

export default CommunicationPlanPage
