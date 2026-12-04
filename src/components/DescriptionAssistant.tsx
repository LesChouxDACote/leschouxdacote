import styled from "@emotion/styled"
import { useState } from "react"
import { useFormContext } from "react-hook-form"
import { Button } from "src/components/Button"
import { COLORS, RADIUS, SIZES } from "src/constants"
import api from "src/helpers/api"
import type { DescriptionResponse } from "src/pages/api/description"

type Failure = Extract<DescriptionResponse, { ok: false }>["reason"]

const FAILURE_MESSAGES: Record<Failure, string> = {
  disabled: "Un administrateur doit activer l'IA de l'application dans Kedalia.",
  quota: "Le plafond mensuel d'utilisation de l'IA est atteint : réessayez le mois prochain.",
  unavailable: "L'IA est momentanément indisponible : réessayez un peu plus tard.",
  refused: "L'IA n'a pas pu traiter cette description : vous pouvez la reformuler et réessayer.",
  error: "L'IA n'a pas pu proposer de version : réessayez dans quelques instants.",
  empty: "Écrivez d'abord une description.",
}

const Wrapper = styled.div`
  margin: -12px 0 20px;
`

const Panel = styled.div`
  margin-top: 12px;
  padding: 12px;
  border: 1px solid ${COLORS.border};
  border-radius: ${RADIUS}px;
  background-color: ${COLORS.background.success};
`

const PanelTitle = styled.p`
  margin: 0 0 8px;
  font-weight: bold;
`

const Proposal = styled.p`
  margin: 0;
  white-space: pre-wrap;
`

const Ideas = styled.div`
  margin-top: 12px;
  font-size: ${SIZES.small}px;
  ul {
    margin: 4px 0 0;
    padding-left: 20px;
  }
`

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
`

const Message = styled.p`
  margin: 8px 0 0;
  font-size: ${SIZES.small}px;
  color: ${COLORS.red};
`

interface AiProposal {
  description: string
  suggestions: string[]
}

// Photo confiée à l'IA : réduite (1024 px au plus de côté, JPEG) pour rester légère ; la photo publiée n'en dépend pas
const AI_PHOTO_SIZE = 1024
const AI_PHOTO_QUALITY = 0.8

export const resizeImage = (file: File): Promise<string | null> =>
  new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      const scale = Math.min(1, AI_PHOTO_SIZE / Math.max(image.naturalWidth, image.naturalHeight))
      const canvas = document.createElement("canvas")
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
      const context = canvas.getContext("2d")
      if (!context) {
        resolve(null)
        return
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      resolve(canvas.toDataURL("image/jpeg", AI_PHOTO_QUALITY))
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(null)
    }
    image.src = url
  })

// Fichier choisi dans le champ photo du formulaire (une FileList pour un champ fichier)
const getChosenFile = (value: unknown): File | null => {
  if (typeof FileList !== "undefined" && value instanceof FileList) {
    return value.item(0)
  }
  if (typeof File !== "undefined" && value instanceof File) {
    return value
  }
  return null
}

interface Props {
  // annonce modifiée : sans nouvelle photo, l'IA regarde celle qui est enregistrée
  productId?: string
}

const DescriptionAssistant = ({ productId }: Props) => {
  const { getValues, setValue, watch } = useFormContext()
  const description: string = watch("description") || ""
  const [loading, setLoading] = useState(false)
  const [proposal, setProposal] = useState<AiProposal | null>(null)
  const [failure, setFailure] = useState<Failure | null>(null)

  const handleImprove = async () => {
    setLoading(true)
    setFailure(null)
    setProposal(null)
    try {
      const values = getValues()
      const file = getChosenFile(values.photo)
      const photo = file ? await resizeImage(file) : null
      const response = (await api.post("description", {
        title: values.title,
        description: values.description,
        quantity: values.quantity,
        unit: values.unit,
        price: values.price,
        tags: values._tags,
        ...(photo ? { photo } : productId ? { productId } : {}),
      })) as unknown as DescriptionResponse
      if (response.ok) {
        setProposal({ description: response.description, suggestions: response.suggestions })
      } else {
        setFailure(response.reason in FAILURE_MESSAGES ? response.reason : "error")
      }
    } catch {
      setFailure("error")
    } finally {
      setLoading(false)
    }
  }

  const handleKeep = () => {
    if (proposal) {
      setValue("description", proposal.description, { shouldDirty: true, shouldValidate: true })
    }
    setProposal(null)
  }

  return (
    <Wrapper>
      <Button type="button" $variant="white" onClick={handleImprove} disabled={loading || !description.trim()}>
        {loading ? "Proposition en cours…" : "Améliorer avec l'IA"}
      </Button>
      {failure && <Message role="alert">{FAILURE_MESSAGES[failure]}</Message>}
      {proposal && (
        <Panel aria-label="Proposition de l'IA">
          <PanelTitle>Proposition de l&apos;IA</PanelTitle>
          <Proposal>{proposal.description}</Proposal>
          {proposal.suggestions.length > 0 && (
            <Ideas>
              Idées pour compléter votre annonce :
              <ul>
                {proposal.suggestions.map((suggestion) => (
                  <li key={suggestion}>{suggestion}</li>
                ))}
              </ul>
            </Ideas>
          )}
          <Actions>
            <Button type="button" $variant="green" onClick={handleKeep}>
              Garder cette version
            </Button>
            <Button type="button" $variant="white" onClick={() => setProposal(null)}>
              Conserver mon texte
            </Button>
          </Actions>
        </Panel>
      )}
    </Wrapper>
  )
}

export default DescriptionAssistant
