import styled from "@emotion/styled"
import { type FormEvent, useCallback, useEffect, useState } from "react"
import { Button } from "src/components/Button"
import Link from "src/components/Link"
import Loader from "src/components/Loader"
import { Text } from "src/components/Text"
import { COLORS, LAYOUT, RADIUS, SIZES } from "src/constants"
import api from "src/helpers/api"
import { useUser } from "src/helpers/auth"
import { cleanTag, MAX_TAG_LENGTH, normalizeTag } from "src/helpers/tagsHarmonisation"
import Layout from "src/layout"
import type {
  TagDecision,
  TagGroup,
  TagsHarmonisationReport,
  TagsHarmonisationResponse,
} from "src/models/TagsHarmonisation"

// Page temporaire (réservée aux administrateurs) : relecture des tags proches puis alignement de Firestore
// et d'Algolia. Les décisions sont gardées dans le navigateur jusqu'à l'alignement.

const STORAGE_KEY = "tags-harmonisation-decisions"
const PRODUCTS_PREVIEW = 5

type Decisions = Record<string, TagDecision>

const Container = styled.div`
  padding: 32px 4rem;
  @media (max-width: ${LAYOUT.mobile}px) {
    padding: 30px 10px;
  }
`
const PageTitle = styled.h1`
  text-align: center;
`
const Intro = styled(Text)`
  max-width: 800px;
  margin: 0 auto;
  text-align: center;
`
const Section = styled.section`
  background-color: ${COLORS.white};
  box-shadow: 5px 5px 20px ${COLORS.shadow.light};
  border-radius: ${RADIUS}px;
  padding: 20px 25px;
  margin-top: 30px;
  color: ${COLORS.text};
  @media (max-width: ${LAYOUT.mobile}px) {
    padding: 20px 15px;
  }
`
const SectionTitle = styled.h2`
  margin: 0 0 15px;
  font-size: ${SIZES.subtitle}px;
  font-weight: 500;
`
const Progress = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 15px;
  justify-content: center;
  margin-top: 20px;
`
const Total = styled.div`
  background-color: ${COLORS.background.success};
  border-radius: ${RADIUS}px;
  padding: 10px 20px;
  strong {
    display: block;
    font-size: ${SIZES.title}px;
    color: ${COLORS.green};
  }
`
const Group = styled.div<{ $done: boolean }>`
  border: 1px solid ${({ $done }) => ($done ? COLORS.green : COLORS.border)};
  border-radius: ${RADIUS}px;
  padding: 15px;
  & + & {
    margin-top: 15px;
  }
`
const GroupTags = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: ${SIZES.subtitle}px;
  strong {
    font-weight: 500;
  }
`
const Muted = styled.span`
  color: ${COLORS.muted};
`
const Choices = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 12px;
`
const ChoiceButton = styled.button`
  font: inherit;
  padding: 5px 14px;
  border-radius: 20px;
  border: 1px solid ${COLORS.green};
  background-color: ${COLORS.white};
  color: ${COLORS.green};
  cursor: pointer;
  &[aria-pressed="true"] {
    background-color: ${COLORS.green};
    color: ${COLORS.white};
  }
`
const RewriteForm = styled.form`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  input {
    font: inherit;
    padding: 5px 10px;
    border: 1px solid ${COLORS.border};
    border-radius: ${RADIUS}px;
  }
`
const Status = styled.p`
  margin: 10px 0 0;
  color: ${COLORS.green};
`
const ProductList = styled.ul`
  margin: 10px 0 0;
  padding-left: 20px;
  a {
    text-decoration: underline;
  }
`
const ToggleButton = styled.button`
  background: none;
  border: none;
  padding: 0;
  font: inherit;
  color: ${COLORS.green};
  text-decoration: underline;
  cursor: pointer;
`
const Center = styled.div`
  text-align: center;
  margin-top: 40px;
  button {
    margin-top: 15px;
  }
`
const ErrorText = styled(Text)`
  color: ${COLORS.red};
  margin-top: 15px;
`

const loadDecisions = (): Decisions => {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    return stored ? (JSON.parse(stored) as Decisions) : {}
  } catch {
    return {}
  }
}

const describeDecision = (decision: TagDecision | undefined) => {
  if (!decision) {
    return null
  }
  if (decision.kind === "keepAll") {
    return "Tous les tags sont gardés tels quels."
  }
  return `Tous les tags du groupe deviendront « ${decision.value} ».`
}

const TagGroupBlock = ({
  group,
  decision,
  onDecide,
}: {
  group: TagGroup
  decision: TagDecision | undefined
  onDecide: (decision: TagDecision | null) => void
}) => {
  const [rewrite, setRewrite] = useState(decision?.kind === "rewrite" ? (decision.value ?? "") : "")
  const [rewriteError, setRewriteError] = useState<string | null>(null)
  const [showProducts, setShowProducts] = useState(false)
  const visibleProducts = showProducts ? group.products : group.products.slice(0, PRODUCTS_PREVIEW)

  const submitRewrite = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const value = cleanTag(rewrite)
    if (!normalizeTag(value)) {
      return setRewriteError("Saisissez une orthographe.")
    }
    if (value.length > MAX_TAG_LENGTH || value.includes(",")) {
      return setRewriteError(`Un tag fait au plus ${MAX_TAG_LENGTH} caractères, sans virgule.`)
    }
    setRewriteError(null)
    onDecide({ groupId: group.id, kind: "rewrite", value })
  }

  return (
    <Group $done={Boolean(decision)}>
      <GroupTags>
        {group.tags.map(({ tag, count }) => (
          <span key={tag}>
            <strong>{tag}</strong>{" "}
            <Muted>
              ({count} annonce{count > 1 ? "s" : ""})
            </Muted>
          </span>
        ))}
      </GroupTags>
      <Choices>
        {group.tags.map(({ tag }) => (
          <ChoiceButton
            key={tag}
            type="button"
            aria-pressed={decision?.kind === "keep" && decision.value === tag}
            onClick={() => onDecide({ groupId: group.id, kind: "keep", value: tag })}
          >
            Garder « {tag} »
          </ChoiceButton>
        ))}
        <ChoiceButton
          type="button"
          aria-pressed={decision?.kind === "keepAll"}
          onClick={() => onDecide({ groupId: group.id, kind: "keepAll" })}
        >
          Garder tous
        </ChoiceButton>
        <RewriteForm onSubmit={submitRewrite}>
          <input
            aria-label="Autre orthographe"
            placeholder="Autre orthographe"
            value={rewrite}
            maxLength={MAX_TAG_LENGTH}
            onChange={(event) => setRewrite(event.target.value)}
          />
          <ChoiceButton type="submit" aria-pressed={decision?.kind === "rewrite"}>
            Utiliser cette orthographe
          </ChoiceButton>
        </RewriteForm>
        {decision && (
          <ToggleButton type="button" onClick={() => onDecide(null)}>
            Annuler mon choix
          </ToggleButton>
        )}
      </Choices>
      {rewriteError && <ErrorText>{rewriteError}</ErrorText>}
      {decision && <Status>{describeDecision(decision)}</Status>}
      <ProductList>
        {visibleProducts.map((product) => (
          <li key={product.objectID}>
            <Link href={`/annonce/${product.objectID}`} target="_blank">
              {product.title}
            </Link>
          </li>
        ))}
      </ProductList>
      {group.products.length > PRODUCTS_PREVIEW && (
        <ToggleButton type="button" onClick={() => setShowProducts(!showProducts)} aria-expanded={showProducts}>
          {showProducts ? "Réduire" : `Voir les ${group.products.length} annonces`}
        </ToggleButton>
      )}
    </Group>
  )
}

export const TagsHarmonisation = () => {
  const { loading: authLoading } = useUser()
  const [data, setData] = useState<TagsHarmonisationResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [decisions, setDecisions] = useState<Decisions>({})
  const [aligning, setAligning] = useState(false)
  const [alignError, setAlignError] = useState<string | null>(null)
  const [report, setReport] = useState<TagsHarmonisationReport | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setData(await api.get<TagsHarmonisationResponse>("tags-harmonisation"))
    } catch {
      setError("Impossible de charger les tags, veuillez réessayer")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    setDecisions(loadDecisions())
  }, [])

  useEffect(() => {
    // L'authentification doit être résolue pour que l'appel porte le token (sinon 403).
    if (authLoading) {
      return
    }
    fetchData()
  }, [authLoading, fetchData])

  const decide = (groupId: string) => (decision: TagDecision | null) => {
    setDecisions((current) => {
      const next = { ...current }
      if (decision) {
        next[groupId] = decision
      } else {
        delete next[groupId]
      }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      return next
    })
  }

  const groups = data?.groups ?? []
  const done = groups.filter((group) => decisions[group.id]).length
  const ready = Boolean(data) && done === groups.length

  const handleAlign = async () => {
    setAligning(true)
    setAlignError(null)
    setReport(null)
    try {
      const result = (await api.post("tags-harmonisation", {
        decisions: groups.map((group) => decisions[group.id]),
      })) as TagsHarmonisationReport
      setReport(result)
      window.localStorage.removeItem(STORAGE_KEY)
      setDecisions({})
      await fetchData()
    } catch (err) {
      setAlignError(
        err instanceof Error && err.name === "ValidationError"
          ? err.message
          : "L'alignement a échoué, veuillez réessayer : il peut être relancé sans risque.",
      )
    } finally {
      setAligning(false)
    }
  }

  return (
    <Layout title="Harmonisation des tags" noindex fullWidth>
      <Container>
        <PageTitle>Harmonisation des tags</PageTitle>
        <Intro>
          Les tags de chaque annonce sont réunis depuis Firebase et la recherche. Les tags qui ne diffèrent que par les
          majuscules, les accents ou les espaces sont déjà fusionnés. Restent ci-dessous les tags proches : votre choix
          s&apos;applique à toutes les annonces concernées.
        </Intro>
        {authLoading || loading ? (
          <Center>
            <Loader />
          </Center>
        ) : error || !data ? (
          <Center>
            <Text>{error}</Text>
            <Button onClick={fetchData}>Réessayer</Button>
          </Center>
        ) : (
          <>
            <Progress>
              <Total>
                <strong>{data.products}</strong>
                annonces
              </Total>
              <Total>
                <strong>{data.tags}</strong>
                tags après fusion
              </Total>
              <Total>
                <strong>
                  {done} / {groups.length}
                </strong>
                groupes traités
              </Total>
            </Progress>

            <Section>
              <SectionTitle>Tags proches</SectionTitle>
              {groups.length === 0 ? (
                <Text>Aucun tag proche : il n&apos;y a rien à relire.</Text>
              ) : (
                groups.map((group) => (
                  <TagGroupBlock
                    key={group.id}
                    group={group}
                    decision={decisions[group.id]}
                    onDecide={decide(group.id)}
                  />
                ))
              )}
            </Section>

            <Section>
              <SectionTitle>Alignement</SectionTitle>
              <Text>
                Écrit la liste finale des tags de chaque annonce dans Firebase et dans la recherche, puis recompte les
                tags proposés pendant la saisie et retire ceux qui ne servent plus.
              </Text>
              {!ready && (
                <Text>
                  Il reste {groups.length - done} groupe{groups.length - done > 1 ? "s" : ""} à traiter.
                </Text>
              )}
              <Center>
                <Button $variant="green" onClick={handleAlign} disabled={!ready || aligning}>
                  {aligning ? "Alignement en cours…" : "Lancer l'alignement"}
                </Button>
              </Center>
              {alignError && <ErrorText>{alignError}</ErrorText>}
              {report && (
                <Progress>
                  <Total>
                    <strong>{report.firestoreUpdated}</strong>
                    annonces mises à jour dans Firebase
                  </Total>
                  <Total>
                    <strong>{report.algoliaUpdated}</strong>
                    annonces mises à jour dans la recherche
                  </Total>
                  <Total>
                    <strong>{report.tagsAdded}</strong>
                    tags ajoutés aux suggestions
                  </Total>
                  <Total>
                    <strong>{report.tagsRemoved}</strong>
                    tags retirés des suggestions
                  </Total>
                  <Total>
                    <strong>{report.tagsTotal}</strong>
                    tags proposés au total
                  </Total>
                </Progress>
              )}
            </Section>
          </>
        )}
      </Container>
    </Layout>
  )
}

export default TagsHarmonisation
