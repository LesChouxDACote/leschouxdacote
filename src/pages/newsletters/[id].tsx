import styled from "@emotion/styled"
import type { GetServerSideProps } from "next"
import React, { useEffect, useMemo, useRef, useState } from "react"
import { Button, LinkButton } from "src/components/Button"
import { ValidationError } from "src/components/Form"
import { COLORS, RADIUS, SIZES } from "src/constants"
import type { NewsletterEmail } from "src/constants/communication"
import {
  AUDIENCE_LABELS,
  getCampaign,
  type NewsletterAudienceSummary as AudienceSummary,
  type NewsletterAudience,
  type NewsletterCampaign,
  type NewsletterSendResult,
} from "src/constants/newsletters"
import api from "src/helpers/api"
import { useUser } from "src/helpers/auth"
import Layout from "src/layout"
import { Column, Page } from "src/layout/content"
import HttpError from "standard-http-error"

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
    margin: 0 0 12px;
  }
`

const ActionRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
`

const Card = styled.section`
  background-color: ${COLORS.white};
  border: 1px solid ${COLORS.border};
  border-radius: ${RADIUS}px;
  padding: 24px;
  margin-bottom: 24px;
  h2 {
    margin: 0 0 12px;
    font-size: ${SIZES.subtitle}px;
    color: ${COLORS.text};
  }
`

const SmallMeta = styled.p`
  margin: 4px 0 0;
  font-size: ${SIZES.small}px;
  color: ${COLORS.muted};
`

const VariantBlock = styled.div`
  border: 1px solid ${COLORS.border};
  border-radius: ${RADIUS}px;
  margin-top: 16px;
  overflow: hidden;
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

const FieldRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border: 1px solid ${COLORS.border};
  border-radius: ${RADIUS}px;
  margin-bottom: 12px;
  background-color: ${COLORS.odd};
`

const FieldText = styled.div`
  flex: 1;
  min-width: 220px;
  span {
    display: block;
    font-size: ${SIZES.small}px;
    color: ${COLORS.muted};
  }
`

const TabRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin: 20px 0 12px;
`

const PreviewFrame = styled.iframe`
  width: 100%;
  height: 760px;
  border: 1px solid ${COLORS.border};
  border-radius: ${RADIUS}px;
  background-color: #f4f8f4;
`

const TestForm = styled.form`
  margin-top: 24px;
  padding-top: 20px;
  border-top: 1px solid ${COLORS.border};
  h3 {
    margin: 0 0 8px;
    font-size: ${SIZES.regular}px;
    color: ${COLORS.text};
  }
`

const InputGroup = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  margin-top: 12px;
`

const EmailInput = styled.input`
  flex: 1;
  min-width: 240px;
  max-width: 380px;
  padding: 9px 12px;
  font-size: ${SIZES.regular}px;
  border: 1px solid ${COLORS.border};
  border-radius: ${RADIUS}px;
  color: ${COLORS.text};
  background-color: ${COLORS.white};
`

const Select = styled.select`
  flex: 1;
  min-width: 240px;
  max-width: 520px;
  padding: 9px 12px;
  font-size: ${SIZES.regular}px;
  border: 1px solid ${COLORS.border};
  border-radius: ${RADIUS}px;
  color: ${COLORS.text};
  background-color: ${COLORS.white};
`

const StatusNotice = styled.p<{ $tone: "success" | "error" }>`
  margin: 12px 0 0;
  padding: 10px 14px;
  border-radius: ${RADIUS}px;
  font-size: ${SIZES.small}px;
  background-color: ${({ $tone }) => ($tone === "success" ? COLORS.background.success : "#fdecec")};
  color: ${({ $tone }) => ($tone === "success" ? COLORS.green : COLORS.red)};
`

const CountBox = styled.div`
  margin-top: 12px;
  padding: 12px 16px;
  background-color: ${COLORS.odd};
  border: 1px solid ${COLORS.border};
  border-radius: ${RADIUS}px;
  font-size: ${SIZES.small}px;
  p {
    margin: 0;
  }
`

const ConfirmBox = styled.div`
  margin-top: 14px;
  padding: 16px;
  background-color: #fff9ec;
  border: 1px solid #e6c67c;
  border-radius: ${RADIUS}px;
  p {
    margin: 0 0 12px;
    font-size: ${SIZES.small}px;
  }
`

const ProgressBarTrack = styled.div`
  width: 100%;
  height: 10px;
  background-color: ${COLORS.odd};
  border-radius: 999px;
  overflow: hidden;
  margin: 12px 0 8px;
`

const ProgressBarFill = styled.div<{ $percent: number }>`
  width: ${({ $percent }) => Math.min(100, Math.max(0, $percent))}%;
  height: 100%;
  background-color: ${COLORS.green};
  transition: width 200ms ease;
`

interface Props {
  isPreview: boolean
  campaign: NewsletterCampaign
}

interface BroadcastProgress {
  total: number
  processed: number
  sent: number
  skipped: number
  failed: number
  stopped: boolean
  // Arrêt automatique après trop d'échecs consécutifs
  aborted: boolean
  lastError: string | null
}

// Un e-mail par appel, avec une courte pause : rien n'est coupé faute de temps et le service d'envoi n'est pas saturé.
const BATCH_SIZE = 1
const PAUSE_BETWEEN_SENDS_MS = 500
const MAX_CONSECUTIVE_FAILURES = 5

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms))

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? "s" : ""}`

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

const NewsletterPage = ({ isPreview, campaign }: Props) => {
  const { authUser, user } = useUser()
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [newsletterTab, setNewsletterTab] = useState<"visual" | "text">("visual")
  const [email, setEmail] = useState("")
  const [sending, setSending] = useState(false)
  const [sendStatus, setSendStatus] = useState<{ tone: "success" | "error"; text: string } | null>(null)
  const copyTimerRef = useRef<number | null>(null)

  const [audience, setAudience] = useState<NewsletterAudience>(campaign.audiences[0])
  const [audienceSummary, setAudienceSummary] = useState<AudienceSummary | null>(null)
  const [loadingAudience, setLoadingAudience] = useState(false)
  const [audienceError, setAudienceError] = useState<string | null>(null)
  const [confirmingBroadcast, setConfirmingBroadcast] = useState(false)
  const [broadcasting, setBroadcasting] = useState(false)
  const [broadcastProgress, setBroadcastProgress] = useState<BroadcastProgress | null>(null)
  const [failedUids, setFailedUids] = useState<string[]>([])
  const [audienceReloadKey, setAudienceReloadKey] = useState(0)
  const cancelBroadcastRef = useRef(false)

  // Destinataire dont l'e-mail est affiché (newsletter personnalisée)
  const [previewUid, setPreviewUid] = useState("")
  const [newsletter, setNewsletter] = useState<NewsletterEmail | null>(null)
  const [loadingNewsletter, setLoadingNewsletter] = useState(false)
  const [newsletterError, setNewsletterError] = useState<string | null>(null)

  const canBroadcast = isPreview || Boolean(user?.isAdmin)
  const candidates = useMemo(() => audienceSummary?.candidates || [], [audienceSummary])

  useEffect(() => {
    if (authUser?.email && !email) {
      setEmail(authUser.email)
    }
  }, [authUser?.email, email])

  useEffect(() => {
    if (!canBroadcast) {
      setAudienceSummary(null)
      setAudienceError(null)
      return
    }

    let cancelled = false
    setLoadingAudience(true)
    setAudienceError(null)
    setConfirmingBroadcast(false)

    api
      .get<AudienceSummary>("newsletter-send", { campaign: campaign.id, audience })
      .then((data) => {
        if (!cancelled) {
          setAudienceSummary(data)
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setAudienceSummary(null)
          if (error instanceof HttpError && error.code === 403) {
            setAudienceError("L'envoi aux utilisateurs est réservé aux comptes administrateurs.")
          } else {
            setAudienceError("Impossible de charger le nombre de destinataires pour le moment.")
          }
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingAudience(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [audience, canBroadcast, audienceReloadKey, campaign.id])

  // Newsletter personnalisée : le premier destinataire est affiché par défaut
  useEffect(() => {
    if (campaign.personalized && !previewUid && candidates.length > 0) {
      setPreviewUid(candidates[0].uid)
    }
  }, [campaign.personalized, previewUid, candidates])

  useEffect(() => {
    if (!canBroadcast || (campaign.personalized && !previewUid)) {
      setNewsletter(null)
      return
    }

    let cancelled = false
    setLoadingNewsletter(true)
    setNewsletterError(null)

    const query: Record<string, string> = { campaign: campaign.id }
    if (campaign.personalized) {
      query.uid = previewUid
    }

    api
      .get<NewsletterEmail>("newsletter-preview", query)
      .then((data) => {
        if (!cancelled) {
          setNewsletter(data)
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setNewsletter(null)
          setNewsletterError(
            error instanceof HttpError && error.code === 404
              ? "Ce destinataire n'a aucune annonce à mettre en avant : aucun e-mail ne lui serait envoyé."
              : "Impossible d'afficher l'e-mail pour le moment.",
          )
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingNewsletter(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [canBroadcast, campaign.id, campaign.personalized, previewUid])

  useEffect(
    () => () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current)
      }
      cancelBroadcastRef.current = true
    },
    [],
  )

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

  const handleSendTest = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSendStatus(null)

    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setSendStatus({ tone: "error", text: "Veuillez renseigner une adresse e-mail." })
      return
    }
    if (campaign.personalized && !previewUid) {
      setSendStatus({ tone: "error", text: "Choisissez d'abord le destinataire dont vous voulez recevoir l'e-mail." })
      return
    }

    setSending(true)
    try {
      await api.post("newsletter-preview", {
        campaign: campaign.id,
        email: trimmedEmail,
        ...(campaign.personalized ? { uid: previewUid } : {}),
      })
      setSendStatus({
        tone: "success",
        text: isPreview
          ? `E-mail d'essai généré pour ${trimmedEmail}. Dans l'Aperçu, ouvrez le bouton « E-mails » pour le consulter.`
          : `E-mail d'essai envoyé à ${trimmedEmail}.`,
      })
    } catch (error) {
      if (error instanceof ValidationError) {
        setSendStatus({ tone: "error", text: error.message })
      } else if (error instanceof HttpError && error.code === 403) {
        setSendStatus({
          tone: "error",
          text: "L'envoi d'un e-mail d'essai sur le site publié est réservé aux comptes administrateurs.",
        })
      } else {
        setSendStatus({
          tone: "error",
          text: "Impossible d'envoyer l'e-mail d'essai pour le moment. Veuillez réessayer.",
        })
      }
    } finally {
      setSending(false)
    }
  }

  const runBroadcast = async (uids: string[]) => {
    if (uids.length === 0) {
      return
    }

    cancelBroadcastRef.current = false
    setConfirmingBroadcast(false)
    setBroadcasting(true)
    setAudienceError(null)

    const progress: BroadcastProgress = {
      total: uids.length,
      processed: 0,
      sent: 0,
      skipped: 0,
      failed: 0,
      stopped: false,
      aborted: false,
      lastError: null,
    }
    const failedNow: string[] = []
    let consecutiveFailures = 0

    setBroadcastProgress({ ...progress })
    setFailedUids([])

    for (let index = 0; index < uids.length; index += BATCH_SIZE) {
      if (cancelBroadcastRef.current) {
        progress.stopped = true
        break
      }

      const batch = uids.slice(index, index + BATCH_SIZE)
      let batchFailed = 0
      try {
        const result = (await api.post("newsletter-send", {
          campaign: campaign.id,
          uids: batch,
        })) as unknown as NewsletterSendResult
        progress.sent += result.sent || 0
        progress.skipped += result.skipped || 0
        batchFailed = result.failed || 0
        if (batchFailed > 0) {
          progress.lastError = result.error || "erreur inconnue du service d'envoi"
        }
      } catch (error) {
        if (error instanceof HttpError && error.code === 403) {
          setAudienceError("L'envoi aux utilisateurs est réservé aux comptes administrateurs.")
          progress.stopped = true
          break
        }
        batchFailed = batch.length
        progress.lastError =
          error instanceof HttpError
            ? `le site n'a pas répondu correctement (erreur ${error.code})`
            : "la connexion au site a été perdue"
      }

      progress.processed += batch.length
      if (batchFailed > 0) {
        progress.failed += batchFailed
        failedNow.push(...batch)
        consecutiveFailures += batchFailed
      } else {
        consecutiveFailures = 0
      }

      if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
        progress.stopped = true
        progress.aborted = true
        setBroadcastProgress({ ...progress })
        break
      }

      setBroadcastProgress({ ...progress })
      if (index + BATCH_SIZE < uids.length) {
        await wait(PAUSE_BETWEEN_SENDS_MS)
      }
    }

    setBroadcastProgress({ ...progress })
    setFailedUids(failedNow)
    setBroadcasting(false)
    setAudienceReloadKey((key) => key + 1)
  }

  const handleStartBroadcast = () => {
    if (audienceSummary) {
      runBroadcast(audienceSummary.recipientUids)
    }
  }

  const handleRetryFailed = () => {
    runBroadcast(failedUids)
  }

  const selectedAudienceLabel = campaign.personalized
    ? campaign.audienceLabel.toLowerCase()
    : AUDIENCE_LABELS[audience].toLowerCase()

  return (
    <Layout title={`Newsletter — ${campaign.title}`} description={campaign.description} noindex fullWidth>
      <Page>
        <Column>
          <IntroCard>
            <h1>Newsletter — {campaign.title}</h1>
            <p>{campaign.description}</p>
            <SmallMeta>
              <strong>Public :</strong> {campaign.audienceLabel}
            </SmallMeta>
            <ActionRow style={{ marginTop: 16 }}>
              <LinkButton href="/newsletters">← Toutes les newsletters</LinkButton>
            </ActionRow>
          </IntroCard>

          <Card>
            <h2>Relire l&apos;e-mail</h2>
            {campaign.personalized && (
              <>
                <SmallMeta>
                  Chaque destinataire reçoit un e-mail qui lui est propre : choisissez celui dont vous voulez relire
                  l&apos;e-mail.
                </SmallMeta>
                <InputGroup>
                  <Select
                    aria-label="Destinataire affiché"
                    value={previewUid}
                    disabled={candidates.length === 0}
                    onChange={(event) => setPreviewUid(event.target.value)}
                  >
                    {candidates.length === 0 && (
                      <option value="">
                        {loadingAudience ? "Chargement des destinataires…" : "Aucun destinataire"}
                      </option>
                    )}
                    {candidates.map((candidate) => (
                      <option key={candidate.uid} value={candidate.uid}>
                        {candidate.label}
                      </option>
                    ))}
                  </Select>
                </InputGroup>
              </>
            )}

            {!canBroadcast ? (
              <CountBox>
                <p>Cette page est réservée aux comptes administrateurs.</p>
              </CountBox>
            ) : loadingNewsletter ? (
              <CountBox>
                <p>Chargement de l&apos;e-mail…</p>
              </CountBox>
            ) : newsletterError ? (
              <StatusNotice $tone="error">{newsletterError}</StatusNotice>
            ) : newsletter ? (
              <>
                <FieldRow style={{ marginTop: 16 }}>
                  <FieldText>
                    <span>Objet de l&apos;e-mail</span>
                    <strong>{newsletter.subject}</strong>
                  </FieldText>
                  <Button type="button" onClick={() => handleCopy("newsletter-subject", newsletter.subject)}>
                    {copiedKey === "newsletter-subject" ? "Copié !" : "Copier l'objet"}
                  </Button>
                </FieldRow>

                <FieldRow>
                  <FieldText>
                    <span>Texte d&apos;aperçu (pré-en-tête)</span>
                    {newsletter.preheader}
                  </FieldText>
                  <Button type="button" onClick={() => handleCopy("newsletter-preheader", newsletter.preheader)}>
                    {copiedKey === "newsletter-preheader" ? "Copié !" : "Copier l'aperçu"}
                  </Button>
                </FieldRow>

                <TabRow>
                  <ActionRow>
                    <Button
                      type="button"
                      $variant={newsletterTab === "visual" ? "green" : "white"}
                      onClick={() => setNewsletterTab("visual")}
                    >
                      Aperçu visuel
                    </Button>
                    <Button
                      type="button"
                      $variant={newsletterTab === "text" ? "green" : "white"}
                      onClick={() => setNewsletterTab("text")}
                    >
                      Texte brut
                    </Button>
                  </ActionRow>

                  <ActionRow>
                    <Button type="button" onClick={() => handleCopy("newsletter-text", newsletter.text)}>
                      {copiedKey === "newsletter-text" ? "Copié !" : "Copier le texte brut"}
                    </Button>
                    <Button
                      type="button"
                      $variant="green"
                      onClick={() => handleCopy("newsletter-html", newsletter.html)}
                    >
                      {copiedKey === "newsletter-html" ? "Copié !" : "Copier la mise en page HTML"}
                    </Button>
                  </ActionRow>
                </TabRow>

                {newsletterTab === "visual" ? (
                  <PreviewFrame srcDoc={newsletter.html} title="Aperçu de la newsletter" sandbox="" />
                ) : (
                  <VariantBlock>
                    <CopyText>{newsletter.text}</CopyText>
                  </VariantBlock>
                )}
              </>
            ) : null}

            <TestForm onSubmit={handleSendTest}>
              <h3>Envoyer un e-mail d&apos;essai</h3>
              <SmallMeta>
                {campaign.personalized
                  ? "Recevez l'e-mail du destinataire choisi ci-dessus, à l'adresse de votre choix. "
                  : "Testez le rendu réel de cet e-mail. "}
                Dans l&apos;Aperçu Kedalia, l&apos;e-mail est capturé sous le bouton « E-mails » sans être envoyé vers
                l&apos;extérieur. Une fois le site publié, cet envoi est réservé aux comptes administrateurs.
              </SmallMeta>
              <InputGroup>
                <EmailInput
                  type="email"
                  aria-label="Adresse e-mail de destination"
                  placeholder="exemple@domaine.fr"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
                <Button type="submit" $variant="green" disabled={sending}>
                  {sending ? "Envoi en cours…" : "Envoyer un e-mail d'essai"}
                </Button>
              </InputGroup>
              {sendStatus && <StatusNotice $tone={sendStatus.tone}>{sendStatus.text}</StatusNotice>}
            </TestForm>
          </Card>

          <Card>
            <h2>Envoyer la newsletter</h2>
            <SmallMeta>
              Chaque destinataire reçoit un lien personnel en bas de l&apos;e-mail pour se désinscrire des futures
              actualités. Les personnes déjà désinscrites sont automatiquement exclues, et personne ne la reçoit deux
              fois.
            </SmallMeta>

            {!canBroadcast ? (
              <CountBox>
                <p>
                  Cet envoi est réservé aux comptes administrateurs. Connectez-vous avec un compte administrateur pour
                  voir le nombre de destinataires et lancer la diffusion.
                </p>
              </CountBox>
            ) : (
              <>
                {campaign.audiences.length > 1 && (
                  <InputGroup role="group" aria-label="Destinataires de la newsletter">
                    {campaign.audiences.map((option) => (
                      <Button
                        key={option}
                        type="button"
                        $variant={audience === option ? "green" : "white"}
                        disabled={broadcasting}
                        onClick={() => {
                          setAudience(option)
                          setBroadcastProgress(null)
                          setFailedUids([])
                        }}
                      >
                        {AUDIENCE_LABELS[option]}
                      </Button>
                    ))}
                  </InputGroup>
                )}

                <CountBox>
                  {loadingAudience ? (
                    <p>Calcul du nombre de destinataires…</p>
                  ) : audienceSummary ? (
                    <p>
                      Pour « {selectedAudienceLabel} » :{" "}
                      <strong>
                        {plural(audienceSummary.alreadySentCount, "personne")} l&apos;
                        {audienceSummary.alreadySentCount > 1 ? "ont" : "a"} déjà reçue
                      </strong>
                      ,{" "}
                      <strong>
                        {audienceSummary.count} l&apos;{audienceSummary.count > 1 ? "attendent" : "attend"} encore
                      </strong>
                      {audienceSummary.unsubscribedCount > 0 &&
                        ` (${plural(audienceSummary.unsubscribedCount, "personne")} ${audienceSummary.unsubscribedCount > 1 ? "désinscrites exclues" : "désinscrite exclue"})`}
                      .
                    </p>
                  ) : (
                    <p>Sélectionnez un groupe pour afficher le nombre de destinataires.</p>
                  )}
                </CountBox>

                {audienceError && <StatusNotice $tone="error">{audienceError}</StatusNotice>}

                {!confirmingBroadcast && !broadcasting && (
                  <InputGroup>
                    <Button
                      type="button"
                      $variant="green"
                      disabled={loadingAudience || !audienceSummary || audienceSummary.count === 0}
                      onClick={() => setConfirmingBroadcast(true)}
                    >
                      {!audienceSummary
                        ? "Envoyer la newsletter"
                        : audienceSummary.count === 0
                          ? "Tout le monde a déjà reçu la newsletter"
                          : audienceSummary.count > 1
                            ? `Envoyer la newsletter aux ${audienceSummary.count} personnes qui ne l'ont pas encore reçue`
                            : "Envoyer la newsletter à la personne qui ne l'a pas encore reçue"}
                    </Button>
                  </InputGroup>
                )}

                {confirmingBroadcast && audienceSummary && (
                  <ConfirmBox>
                    <p>
                      Vous êtes sur le point d&apos;envoyer cette newsletter à{" "}
                      <strong>
                        {audienceSummary.count} destinataire{audienceSummary.count > 1 ? "s" : ""}
                      </strong>{" "}
                      ({selectedAudienceLabel}).{" "}
                      {isPreview
                        ? "Dans l'Aperçu, tous les e-mails sont capturés localement sous « E-mails » et ne partent jamais vers les utilisateurs."
                        : "Une fois confirmé, les e-mails partiront un par un : gardez cette page ouverte pendant l'envoi. Vous pourrez l'interrompre et le reprendre plus tard sans doublon."}
                    </p>
                    {!audienceSummary.historyChecked && (
                      <StatusNotice $tone="error">
                        Attention : l&apos;historique du service d&apos;envoi n&apos;a pas pu être lu. Les personnes qui
                        auraient reçu la newsletter lors de l&apos;envoi précédent ne sont donc pas connues, et
                        pourraient la recevoir une seconde fois.
                      </StatusNotice>
                    )}
                    <ActionRow>
                      <Button type="button" $variant="green" onClick={handleStartBroadcast}>
                        Confirmer l&apos;envoi
                      </Button>
                      <Button type="button" onClick={() => setConfirmingBroadcast(false)}>
                        Annuler
                      </Button>
                    </ActionRow>
                  </ConfirmBox>
                )}

                {broadcastProgress && (
                  <div style={{ marginTop: 12 }}>
                    <ProgressBarTrack>
                      <ProgressBarFill
                        $percent={
                          broadcastProgress.total > 0
                            ? Math.round((broadcastProgress.processed / broadcastProgress.total) * 100)
                            : 0
                        }
                      />
                    </ProgressBarTrack>
                    {broadcasting ? (
                      <ActionRow>
                        <SmallMeta style={{ margin: 0 }}>
                          Envoi progressif en cours : {broadcastProgress.processed} / {broadcastProgress.total} (
                          {broadcastProgress.sent} envoyé{broadcastProgress.sent > 1 ? "s" : ""})…
                        </SmallMeta>
                        <Button
                          type="button"
                          $variant="red"
                          onClick={() => {
                            cancelBroadcastRef.current = true
                          }}
                        >
                          Interrompre l&apos;envoi
                        </Button>
                      </ActionRow>
                    ) : (
                      <>
                        <StatusNotice
                          $tone={broadcastProgress.failed > 0 || broadcastProgress.stopped ? "error" : "success"}
                        >
                          {broadcastProgress.aborted
                            ? `Envoi arrêté après ${MAX_CONSECUTIVE_FAILURES} échecs de suite : ${broadcastProgress.lastError}. `
                            : broadcastProgress.stopped
                              ? "Envoi interrompu : "
                              : "Envoi terminé : "}
                          {plural(broadcastProgress.sent, "e-mail")} envoyé{broadcastProgress.sent > 1 ? "s" : ""}
                          {broadcastProgress.skipped > 0 &&
                            `, ${broadcastProgress.skipped} ignoré${broadcastProgress.skipped > 1 ? "s" : ""}`}
                          {broadcastProgress.failed > 0 && `, ${broadcastProgress.failed} en échec`}.
                          {!broadcastProgress.aborted &&
                            broadcastProgress.lastError &&
                            ` Raison du dernier échec : ${broadcastProgress.lastError}.`}
                          {isPreview ? " Consultez-les sous le bouton « E-mails » de l'Aperçu." : ""}
                        </StatusNotice>
                        {failedUids.length > 0 && (
                          <ActionRow>
                            <Button type="button" $variant="green" onClick={handleRetryFailed}>
                              Relancer les échecs
                            </Button>
                          </ActionRow>
                        )}
                      </>
                    )}
                  </div>
                )}
              </>
            )}
          </Card>
        </Column>
      </Page>
    </Layout>
  )
}

export const getServerSideProps: GetServerSideProps<Props> = async ({ params }) => {
  const campaign = getCampaign(params?.id)
  if (!campaign) {
    return { notFound: true }
  }
  return {
    props: {
      isPreview: Boolean(process.env.MAIL_RELAY_URL),
      campaign,
    },
  }
}

export default NewsletterPage
