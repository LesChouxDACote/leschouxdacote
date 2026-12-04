import styled from "@emotion/styled"
import { useRouter } from "next/router"
import { useCallback, useEffect, useRef, useState } from "react"
import { Button, LinkButton } from "src/components/Button"
import { COLORS, CONTACT_EMAIL, RADIUS, SIZES } from "src/constants"
import { RELAUNCH_DURATIONS, type RelaunchResult } from "src/constants/relaunch"
import api from "src/helpers/api"
import { formatDate } from "src/helpers/date"
import Layout from "src/layout"
import { Column, Page } from "src/layout/content"

// Remise en ligne d'une annonce depuis un e-mail aux producteurs, sans connexion. Avec une durée dans le lien,
// l'annonce est prolongée dès l'ouverture ; sans, les durées sont proposées en boutons.

const Card = styled.section`
  max-width: 640px;
  margin: 0 auto;
  background-color: ${COLORS.white};
  border: 1px solid ${COLORS.border};
  border-radius: ${RADIUS}px;
  padding: 28px;
  h1 {
    margin: 0 0 12px;
    font-size: ${SIZES.title}px;
  }
  p {
    margin: 0 0 16px;
  }
`

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 20px;
`

const Notice = styled.p<{ $tone: "success" | "error" }>`
  padding: 12px 16px;
  border-radius: ${RADIUS}px;
  background-color: ${({ $tone }) => ($tone === "success" ? COLORS.background.success : "#fdecec")};
  color: ${({ $tone }) => ($tone === "success" ? COLORS.green : COLORS.red)};
`

const formatEnd = (expires: number | null | undefined) => (expires ? formatDate(expires, "EEEE d MMMM yyyy") : "")

const isOnline = (expires: number | null | undefined) => Boolean(expires && expires > Date.now())

const RelaunchPage = () => {
  const router = useRouter()
  const e = typeof router.query.e === "string" ? router.query.e : ""
  const p = typeof router.query.p === "string" ? router.query.p : ""
  const t = typeof router.query.t === "string" ? router.query.t : ""
  const d = typeof router.query.d === "string" ? router.query.d : ""

  const [result, setResult] = useState<RelaunchResult | null>(null)
  const [failed, setFailed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const started = useRef(false)

  const send = useCallback(
    async (days?: number) => {
      setFailed(false)
      setSubmitting(true)
      try {
        const data = await api.request<RelaunchResult>("POST", "relaunch", { e, p, t, ...(days ? { d: days } : {}) })
        setResult(data)
      } catch {
        setFailed(true)
      } finally {
        setSubmitting(false)
      }
    },
    [e, p, t],
  )

  useEffect(() => {
    if (!router.isReady || started.current) {
      return
    }
    started.current = true
    if (!e || !p || !t) {
      setResult({ status: "invalid" })
      return
    }
    send(d ? Number(d) : undefined)
  }, [router.isReady, e, p, t, d, send])

  const editLink = result?.productId ? `/compte/producteur/annonce/${result.productId}` : "/compte/producteur/annonces"
  const choices = RELAUNCH_DURATIONS.filter(({ days }) => days <= (result?.maxDays ?? 0))

  const renderChoices = () => (
    <>
      {choices.length > 0 ? (
        <Actions>
          {choices.map(({ days, label }) => (
            <Button key={days} type="button" $variant="green" onClick={() => send(days)} disabled={submitting}>
              {label}
            </Button>
          ))}
        </Actions>
      ) : (
        <p>Cette annonce est déjà publiée pour la durée maximale.</p>
      )}
      <Actions>
        <LinkButton href={editLink}>Modifier l&apos;annonce</LinkButton>
      </Actions>
    </>
  )

  const renderContent = () => {
    if (failed) {
      return (
        <>
          <Notice $tone="error">
            Impossible de remettre l&apos;annonce en ligne pour le moment. Réessayez, ou écrivez-nous à {CONTACT_EMAIL}.
          </Notice>
          <Actions>
            <Button type="button" $variant="green" onClick={() => send(d ? Number(d) : undefined)}>
              Réessayer
            </Button>
          </Actions>
        </>
      )
    }
    if (!result) {
      return <p>Chargement…</p>
    }
    switch (result.status) {
      case "invalid":
        return (
          <>
            <Notice $tone="error">Ce lien est invalide, ou l&apos;annonce n&apos;existe plus.</Notice>
            <p>Retrouvez toutes vos annonces dans votre espace producteur.</p>
            <Actions>
              <LinkButton href="/compte/producteur/annonces" $variant="green">
                Mes annonces
              </LinkButton>
            </Actions>
          </>
        )
      case "extended":
      case "already":
        return (
          <>
            <Notice $tone="success">
              Votre annonce « {result.title} » est en ligne jusqu&apos;au {formatEnd(result.expires)}.
            </Notice>
            <p>Vos abonnés et les acheteurs autour de chez vous peuvent de nouveau la voir. Merci !</p>
            <Actions>
              <LinkButton href={editLink} $variant="green">
                Modifier l&apos;annonce
              </LinkButton>
              <LinkButton href="/compte/producteur/annonces">Mes annonces</LinkButton>
            </Actions>
          </>
        )
      case "max":
        return (
          <>
            <Notice $tone="error">
              Cette durée dépasse la durée maximale de publication de l&apos;annonce « {result.title} ».
            </Notice>
            {renderChoices()}
          </>
        )
      case "sample":
        return (
          <>
            <Notice $tone="error">
              Ce lien vient d&apos;un e-mail d&apos;exemple : l&apos;annonce « {result.title} » n&apos;est pas la vôtre,
              elle n&apos;a pas été modifiée.
            </Notice>
          </>
        )
      default:
        return (
          <>
            <p>
              <strong>{result.title}</strong>
              <br />
              {isOnline(result.expires)
                ? `En ligne jusqu'au ${formatEnd(result.expires)}.`
                : "Cette annonce n'est plus en ligne."}
            </p>
            <p>Pour combien de temps voulez-vous la publier ?</p>
            {renderChoices()}
          </>
        )
    }
  }

  return (
    <Layout title="Remettre mon annonce en ligne" noindex fullWidth>
      <Page>
        <Column>
          <Card>
            <h1>Remettre mon annonce en ligne</h1>
            {!router.isReady ? <p>Chargement…</p> : renderContent()}
          </Card>
        </Column>
      </Page>
    </Layout>
  )
}

export default RelaunchPage
