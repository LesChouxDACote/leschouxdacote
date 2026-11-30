import styled from "@emotion/styled"
import { useRouter } from "next/router"
import { useEffect, useState } from "react"
import { Button, LinkButton } from "src/components/Button"
import { COLORS, CONTACT_EMAIL, RADIUS, SIZES, UNIT_LABELS } from "src/constants"
import api from "src/helpers/api"
import { formatSlotHeading } from "src/helpers/date"
import Layout from "src/layout"
import { Column, Page } from "src/layout/content"
import type { GuestBookingSummary } from "src/models/Booking"
import HttpError from "standard-http-error"

// Annulation d'une réservation faite sans compte, avec le lien de l'e-mail récapitulatif.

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

const Summary = styled.ul`
  margin: 0 0 16px;
  padding-left: 20px;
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

type Status = "loading" | "ready" | "invalid" | "error" | "done"

const CancelGuestBookingPage = () => {
  const router = useRouter()
  const id = typeof router.query.id === "string" ? router.query.id : ""
  const token = typeof router.query.token === "string" ? router.query.token : ""

  const [status, setStatus] = useState<Status>("loading")
  const [summary, setSummary] = useState<GuestBookingSummary | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!router.isReady) {
      return
    }
    if (!id || !token) {
      setStatus("invalid")
      return
    }
    api
      .get<GuestBookingSummary>("reservation-cancel", { id, token })
      .then((data) => {
        setSummary(data)
        setStatus("ready")
      })
      .catch((err) => setStatus(err instanceof HttpError && err.code === 404 ? "invalid" : "error"))
  }, [router.isReady, id, token])

  const handleConfirm = async () => {
    setError(null)
    setSubmitting(true)
    try {
      await api.post("reservation-cancel", { id, token })
      setStatus("done")
    } catch (err) {
      if (err instanceof HttpError && err.code === 404) {
        setStatus("invalid")
      } else if (err instanceof HttpError && err.code === 400) {
        setError("Ce créneau est passé : la réservation ne peut plus être annulée.")
      } else {
        setError("Impossible d'annuler la réservation pour le moment, veuillez réessayer.")
      }
    } finally {
      setSubmitting(false)
    }
  }

  const unitLabel = summary?.unit ? UNIT_LABELS[summary.unit] : ""

  return (
    <Layout title="Annuler ma réservation" noindex fullWidth>
      <Page>
        <Column>
          <Card>
            <h1>Annuler ma réservation</h1>

            {status === "loading" && <p>Chargement…</p>}

            {status === "done" && (
              <>
                <Notice $tone="success">
                  Votre réservation est bien annulée. Le producteur en est prévenu, et un e-mail de confirmation vous a
                  été envoyé.
                </Notice>
                <Actions>
                  {summary?.title && (
                    <LinkButton href={`/annonce/${summary.productId}`} $variant="green">
                      Revoir l&apos;annonce
                    </LinkButton>
                  )}
                  <LinkButton href="/">Retour à l&apos;accueil</LinkButton>
                </Actions>
              </>
            )}

            {status === "invalid" && (
              <>
                <p>
                  Ce lien d&apos;annulation n&apos;est pas valide, ou la réservation a déjà été annulée. Vérifiez que
                  vous avez bien ouvert le lien complet de l&apos;e-mail reçu.
                </p>
                <p>Pour toute question sur votre réservation, contactez directement le producteur.</p>
                <Actions>
                  <LinkButton href="/" $variant="green">
                    Retour à l&apos;accueil
                  </LinkButton>
                </Actions>
              </>
            )}

            {status === "error" && (
              <>
                <Notice $tone="error">
                  Impossible de retrouver la réservation pour le moment. Réessayez plus tard, ou écrivez-nous à{" "}
                  {CONTACT_EMAIL}.
                </Notice>
              </>
            )}

            {status === "ready" && summary && (
              <>
                <Summary>
                  <li>{`Produit : ${summary.title ?? "annonce plus disponible"}`}</li>
                  {summary.producer && <li>{`Producteur : ${summary.producer}`}</li>}
                  <li>{`Créneau : ${formatSlotHeading(summary.slotDate, summary.heureDebut, summary.heureFin)}`}</li>
                  <li>{`Quantité : ${[summary.quantity, unitLabel].filter((part) => part !== "").join(" ")}`}</li>
                </Summary>
                {summary.isPast ? (
                  <>
                    <p>Ce créneau est passé : la réservation ne peut plus être annulée.</p>
                    <Actions>
                      <LinkButton href="/" $variant="green">
                        Retour à l&apos;accueil
                      </LinkButton>
                    </Actions>
                  </>
                ) : (
                  <>
                    <p>
                      Confirmez-vous l&apos;annulation de cette réservation ? La quantité réservée sera libérée et le
                      producteur sera prévenu.
                    </p>
                    {error && <Notice $tone="error">{error}</Notice>}
                    <Actions>
                      <Button type="button" $variant="green" onClick={handleConfirm} disabled={submitting}>
                        {submitting ? "Annulation…" : "Confirmer l’annulation"}
                      </Button>
                      <LinkButton href="/">Garder ma réservation</LinkButton>
                    </Actions>
                  </>
                )}
              </>
            )}
          </Card>
        </Column>
      </Page>
    </Layout>
  )
}

export default CancelGuestBookingPage
