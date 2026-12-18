import styled from "@emotion/styled"
import { type ReactNode, useCallback, useEffect, useState } from "react"
import { Button } from "src/components/Button"
import { ValidationError } from "src/components/Form"
import Link from "src/components/Link"
import Loader from "src/components/Loader"
import { Text } from "src/components/Text"
import { COLORS, LAYOUT, LONG_PUBLICATION_DAYS, RADIUS, SHORTENED_PUBLICATION_DAYS, SIZES } from "src/constants"
import {
  PRODUCER_EMAIL_LABELS,
  PRODUCER_EMAIL_TYPES,
  type ProducerEmailType,
  RELAUNCH_DURATIONS,
} from "src/constants/relaunch"
import api from "src/helpers/api"
import { useUser } from "src/helpers/auth"
import {
  countByStatus,
  DASHBOARD_LIST_SIZE,
  DASHBOARD_PRODUCTS_SIZE,
  filterProducts,
  formatRate,
  type ProductSortColumn,
  type ProductStatusFilter,
  type RelaunchSortColumn,
  type SortDirection,
  sortProducts,
  sortRelaunchProducers,
  splitActive,
} from "src/helpers/dashboard"
import { formatDate, formatSlotHeading, getRemainingDays } from "src/helpers/date"
import { getProductPath } from "src/helpers/url"
import Layout from "src/layout"
import type {
  DashboardProducerSlots,
  DashboardProduct,
  DashboardProductStatus,
  DashboardRelaunchProducer,
  DashboardResponse,
  ShortenPublicationsResponse,
} from "src/models/Dashboard"

const Container = styled.div`
  padding: 32px 4rem;
  @media (max-width: ${LAYOUT.mobile}px) {
    padding: 30px 10px;
  }
`
const PageTitle = styled.h1`
  text-align: center;
`
const Section = styled.section`
  background-color: ${COLORS.white};
  box-shadow: 5px 5px 20px ${COLORS.shadow.light};
  border-radius: ${RADIUS}px;
  padding: 20px 25px;
  margin-top: 30px;
  overflow-x: auto;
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
// Créneaux et Suivis côte à côte sur grand écran, empilés en dessous
const Columns = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 30px;
  align-items: start;
  margin-top: 30px;
  > section {
    margin-top: 0;
  }
  @media (max-width: ${LAYOUT.tablet}px) {
    grid-template-columns: minmax(0, 1fr);
  }
`
const Filters = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 15px;
`
const FilterButton = styled.button`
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
const SortButton = styled.button`
  background: none;
  border: none;
  padding: 0;
  font: inherit;
  font-weight: 500;
  color: inherit;
  cursor: pointer;
  text-align: inherit;
`
const Totals = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 15px;
  margin-bottom: 20px;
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
const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  th,
  td {
    padding: 8px 10px;
    text-align: left;
    border-bottom: 1px solid ${COLORS.border};
  }
  th {
    font-weight: 500;
  }
  td.number,
  th.number {
    text-align: right;
    white-space: nowrap;
  }
  td.nowrap {
    white-space: nowrap;
  }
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
  text-align: left;
`
const SlotsCell = styled.td`
  background-color: ${COLORS.odd};
`
const Past = styled.span`
  color: ${COLORS.muted};
`
const ListFooter = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-top: 15px;
`
const Muted = styled(Text)`
  color: ${COLORS.muted};
`
const ShortenBar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 15px;
  margin-bottom: 15px;
  p {
    margin: 0;
  }
`
const SubTitle = styled.h3`
  margin: 25px 0 10px;
  font-size: ${SIZES.regular}px;
  font-weight: 500;
`
const Center = styled.div`
  text-align: center;
  margin-top: 40px;
  button {
    margin-top: 15px;
  }
`

const ProducerSlotsRow = ({ producer }: { producer: DashboardProducerSlots }) => {
  const [open, setOpen] = useState(false)
  const hasSlots = producer.slots.length > 0

  return (
    <>
      <tr>
        <td>
          {hasSlots ? (
            <ToggleButton type="button" onClick={() => setOpen(!open)} aria-expanded={open}>
              {open ? "▾" : "▸"} {producer.name}
            </ToggleButton>
          ) : (
            producer.name
          )}
        </td>
        <td className="number">{producer.upcoming}</td>
        <td className="number">{producer.past}</td>
      </tr>
      {open && (
        <tr>
          <SlotsCell colSpan={3}>
            <Table>
              <thead>
                <tr>
                  <th>Créneau</th>
                  <th>Annonce</th>
                  <th>Réservation</th>
                  <th className="number">Réservations reçues</th>
                </tr>
              </thead>
              <tbody>
                {producer.slots.map((slot) => (
                  <tr key={`${slot.productId}_${slot.date}_${slot.heureDebut}_${slot.heureFin}`}>
                    <td>
                      {slot.isPast ? (
                        <Past>{formatSlotHeading(slot.date, slot.heureDebut, slot.heureFin)} (passé)</Past>
                      ) : (
                        formatSlotHeading(slot.date, slot.heureDebut, slot.heureFin)
                      )}
                    </td>
                    <td>
                      <Link
                        href={getProductPath({
                          objectID: slot.productId,
                          title: slot.productTitle,
                          city: slot.productCity,
                        })}
                      >
                        {slot.productTitle}
                      </Link>
                    </td>
                    <td>{slot.reservationEnabled ? "Activée" : "Non activée"}</td>
                    <td className="number">{slot.reservationEnabled ? slot.bookings : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </SlotsCell>
        </tr>
      )}
    </>
  )
}

interface ProducerListProps<T> {
  items: T[]
  isActive: (item: T) => boolean
  head: ReactNode
  renderRow: (item: T) => ReactNode
  inactiveLabel: (count: number) => string
}

// Liste des producteurs actifs, repliée sur les premiers, avec le nombre de producteurs écartés
const ProducerList = <T,>({ items, isActive, head, renderRow, inactiveLabel }: ProducerListProps<T>) => {
  const [expanded, setExpanded] = useState(false)
  const { active, inactive } = splitActive(items, isActive)
  const collapsible = active.length > DASHBOARD_LIST_SIZE
  const visible = expanded || !collapsible ? active : active.slice(0, DASHBOARD_LIST_SIZE)

  return (
    <>
      {active.length > 0 && (
        <Table>
          <thead>{head}</thead>
          <tbody>{visible.map(renderRow)}</tbody>
        </Table>
      )}
      {(collapsible || inactive > 0) && (
        <ListFooter>
          {inactive > 0 && <Muted>{inactiveLabel(inactive)}</Muted>}
          {collapsible && (
            <ToggleButton type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
              {expanded ? "Réduire" : `Voir tout (${active.length})`}
            </ToggleButton>
          )}
        </ListFooter>
      )}
    </>
  )
}

const STATUS_LABELS: Record<DashboardProductStatus, string> = {
  online: "En ligne",
  expired: "Expirée",
  disabled: "Désactivée",
}
const STATUS_FILTERS: { value: ProductStatusFilter; label: string }[] = [
  { value: "all", label: "Toutes" },
  { value: "online", label: "En ligne" },
  { value: "expired", label: "Expirées" },
  { value: "disabled", label: "Désactivées" },
]
const PRODUCT_COLUMNS: { column: ProductSortColumn; label: string; number?: boolean }[] = [
  { column: "title", label: "Annonce" },
  { column: "producer", label: "Producteur" },
  { column: "status", label: "Statut" },
  { column: "created", label: "Création" },
  { column: "updated", label: "Dernière modification" },
  { column: "disabled", label: "Dernière désactivation" },
  { column: "published", label: "Republication" },
  { column: "expires", label: "Fin de publication" },
  { column: "remaining", label: "Jours restants", number: true },
  { column: "views", label: "Vues", number: true },
]
// Sens du premier clic sur une colonne : alphabétique pour le texte, plus récent / plus vu d'abord sinon
const FIRST_DIRECTION: Record<ProductSortColumn, SortDirection> = {
  title: "asc",
  producer: "asc",
  status: "asc",
  created: "desc",
  updated: "desc",
  disabled: "desc",
  published: "desc",
  expires: "asc",
  remaining: "asc",
  views: "desc",
}

const formatDay = (ts: number | null) => (ts ? formatDate(ts, "dd/MM/yyyy") : "")
const formatRemaining = (expires: number | null) => getRemainingDays(expires) ?? "–"

const ProductsTable = ({ products }: { products: DashboardProduct[] }) => {
  const [status, setStatus] = useState<ProductStatusFilter>("all")
  const [sort, setSort] = useState<{ column: ProductSortColumn; direction: SortDirection }>({
    column: "views",
    direction: "desc",
  })
  const [expanded, setExpanded] = useState(false)

  const counts = countByStatus(products)
  const sorted = sortProducts(filterProducts(products, status), sort.column, sort.direction)
  const collapsible = sorted.length > DASHBOARD_PRODUCTS_SIZE
  const visible = expanded || !collapsible ? sorted : sorted.slice(0, DASHBOARD_PRODUCTS_SIZE)

  const changeStatus = (value: ProductStatusFilter) => {
    setStatus(value)
    setExpanded(false)
  }
  const changeSort = (column: ProductSortColumn) =>
    setSort((current) =>
      current.column === column
        ? { column, direction: current.direction === "asc" ? "desc" : "asc" }
        : { column, direction: FIRST_DIRECTION[column] },
    )

  return (
    <>
      <Filters role="group" aria-label="Statut des annonces">
        {STATUS_FILTERS.map(({ value, label }) => (
          <FilterButton key={value} type="button" aria-pressed={status === value} onClick={() => changeStatus(value)}>
            {label} ({counts[value]})
          </FilterButton>
        ))}
      </Filters>
      {sorted.length === 0 ? (
        <Text>Aucune annonce.</Text>
      ) : (
        <Table>
          <thead>
            <tr>
              {PRODUCT_COLUMNS.map(({ column, label, number }) => {
                const active = sort.column === column
                return (
                  <th
                    key={column}
                    className={number ? "number" : undefined}
                    aria-sort={active ? (sort.direction === "asc" ? "ascending" : "descending") : "none"}
                  >
                    <SortButton type="button" onClick={() => changeSort(column)}>
                      {label} {active ? (sort.direction === "asc" ? "▲" : "▼") : ""}
                    </SortButton>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {visible.map((product) => (
              <tr key={product.objectID}>
                <td>
                  <Link href={getProductPath(product)}>{product.title}</Link>
                </td>
                <td>
                  <Link href={`/producteur/${product.producerId}`}>{product.producer}</Link>
                </td>
                <td className="nowrap">{STATUS_LABELS[product.status]}</td>
                <td className="nowrap">{formatDay(product.created)}</td>
                <td className="nowrap">{formatDay(product.updated)}</td>
                <td className="nowrap">{formatDay(product.disabled)}</td>
                <td className="nowrap">{formatDay(product.published)}</td>
                <td className="nowrap">{formatDay(product.expires)}</td>
                <td className="number">{formatRemaining(product.expires)}</td>
                <td className="number">{product.views}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {collapsible && (
        <ListFooter>
          <ToggleButton type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
            {expanded ? "Réduire" : `Voir tout (${sorted.length})`}
          </ToggleButton>
        </ListFooter>
      )}
    </>
  )
}

const MONTH_NAMES = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
]
const formatMonth = (month: string) => {
  const [year, index] = month.split("-")
  return `${MONTH_NAMES[Number(index) - 1] ?? index} ${year}`
}
const formatDurations = (durations: Record<string, number>) =>
  RELAUNCH_DURATIONS.map(({ days, label }) => `${label} : ${durations[days] ?? 0}`).join(" · ")

const RELAUNCH_COLUMNS: { column: RelaunchSortColumn; label: string; number?: boolean }[] = [
  { column: "name", label: "Producteur" },
  { column: "received", label: "E-mails reçus", number: true },
  { column: "clicked", label: "Clics", number: true },
  { column: "republished", label: "Remises en ligne", number: true },
  { column: "lastRepublished", label: "Dernière remise en ligne", number: true },
]

// Ramène à SHORTENED_PUBLICATION_DAYS jours les anciennes annonces publiées pour plus de LONG_PUBLICATION_DAYS jours,
// puis recharge le tableau de bord. Le message est gardé par le tableau de bord : le rechargement démonte ce bouton.
const ShortenPublications = ({
  message,
  setMessage,
  onDone,
}: {
  message: string | null
  setMessage: (message: string | null) => void
  onDone: () => void
}) => {
  const [running, setRunning] = useState(false)

  const shorten = async () => {
    if (
      !window.confirm(
        `Les annonces auxquelles il reste plus de ${LONG_PUBLICATION_DAYS} jours n'auront plus que ${SHORTENED_PUBLICATION_DAYS} jours de publication. Continuer ?`,
      )
    ) {
      return
    }
    setRunning(true)
    setMessage(null)
    try {
      const { shortened = 0 } = (await api.post("shorten-publications", {})) as ShortenPublicationsResponse
      setMessage(
        shortened
          ? `${shortened} annonce${shortened > 1 ? "s" : ""} raccourcie${shortened > 1 ? "s" : ""} à ${SHORTENED_PUBLICATION_DAYS} jours`
          : `Aucune annonce de plus de ${LONG_PUBLICATION_DAYS} jours`,
      )
      onDone()
    } catch {
      setMessage("Impossible de raccourcir les annonces, veuillez réessayer")
    } finally {
      setRunning(false)
    }
  }

  return (
    <ShortenBar>
      <Button type="button" onClick={shorten} disabled={running}>
        {running ? "Raccourcissement…" : `Raccourcir les annonces de plus de ${LONG_PUBLICATION_DAYS} jours`}
      </Button>
      {message && <Muted role="status">{message}</Muted>}
    </ShortenBar>
  )
}

const SampleButtons = () => {
  const [sending, setSending] = useState<ProducerEmailType | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const sendSample = async (type: ProducerEmailType) => {
    setSending(type)
    setMessage(null)
    try {
      await api.post("relaunch-sample", { type })
      setMessage(`Exemple « ${PRODUCER_EMAIL_LABELS[type]} » envoyé à votre adresse.`)
    } catch (error) {
      setMessage(error instanceof ValidationError ? error.message : "L'exemple n'a pas pu être envoyé.")
    } finally {
      setSending(null)
    }
  }

  return (
    <>
      <Filters role="group" aria-label="M'envoyer un exemple">
        {PRODUCER_EMAIL_TYPES.map((type) => (
          <FilterButton key={type} type="button" onClick={() => sendSample(type)} disabled={sending !== null}>
            {sending === type ? "Envoi…" : PRODUCER_EMAIL_LABELS[type]}
          </FilterButton>
        ))}
      </Filters>
      {message && <Muted>{message}</Muted>}
    </>
  )
}

const RelaunchProducersTable = ({ producers }: { producers: DashboardRelaunchProducer[] }) => {
  const [sort, setSort] = useState<{ column: RelaunchSortColumn; direction: SortDirection } | null>(null)
  const [expanded, setExpanded] = useState(false)

  const sorted = sort ? sortRelaunchProducers(producers, sort.column, sort.direction) : producers
  const collapsible = sorted.length > DASHBOARD_LIST_SIZE
  const visible = expanded || !collapsible ? sorted : sorted.slice(0, DASHBOARD_LIST_SIZE)

  const changeSort = (column: RelaunchSortColumn) =>
    setSort((current) =>
      current?.column === column
        ? { column, direction: current.direction === "asc" ? "desc" : "asc" }
        : { column, direction: column === "name" ? "asc" : "desc" },
    )

  return (
    <>
      <Table aria-label="Relances par producteur">
        <thead>
          <tr>
            {RELAUNCH_COLUMNS.map(({ column, label, number }) => {
              const active = sort?.column === column
              return (
                <th
                  key={column}
                  className={number ? "number" : undefined}
                  aria-sort={active ? (sort.direction === "asc" ? "ascending" : "descending") : "none"}
                >
                  <SortButton type="button" onClick={() => changeSort(column)}>
                    {label} {active ? (sort.direction === "asc" ? "▲" : "▼") : ""}
                  </SortButton>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {visible.map((producer) => (
            <tr key={producer.uid}>
              <td>
                <Link href={`/producteur/${producer.uid}`}>{producer.name}</Link>
              </td>
              <td className="number">{producer.received}</td>
              <td className="number">{producer.clicked}</td>
              <td className="number">{producer.republished}</td>
              <td className="number">{formatDay(producer.lastRepublished) || "–"}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      {collapsible && (
        <ListFooter>
          <ToggleButton type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
            {expanded ? "Réduire" : `Voir tout (${sorted.length})`}
          </ToggleButton>
        </ListFooter>
      )}
    </>
  )
}

const RelaunchSection = ({ relaunch }: { relaunch: DashboardResponse["relaunch"] }) => (
  <Section aria-labelledby="relaunch-title">
    <SectionTitle id="relaunch-title">Relances producteurs</SectionTitle>
    <Muted>
      E-mails envoyés aux producteurs pour remettre leurs annonces en ligne : rappel 3 jours avant la fin, fin
      d&apos;annonce, relances à 1 semaine et à 1 mois, bilan mensuel. Les ouvertures ne sont pas comptées, seulement
      les clics.
    </Muted>

    <SubTitle>M&apos;envoyer un exemple</SubTitle>
    <SampleButtons />

    <SubTitle>Total par mois</SubTitle>
    {relaunch.months.length === 0 ? (
      <Text>Aucun e-mail de relance envoyé pour le moment.</Text>
    ) : (
      <Table aria-label="Relances par mois">
        <thead>
          <tr>
            <th>Mois</th>
            <th>E-mail</th>
            <th className="number">Envoyés</th>
            <th className="number">Clics</th>
            <th className="number">Annonces proposées</th>
            <th className="number">Remises en ligne</th>
            <th className="number">Part remise en ligne</th>
            <th>Durées choisies</th>
          </tr>
        </thead>
        <tbody>
          {relaunch.months.map((row) => (
            <tr key={`${row.month}_${row.type}`}>
              <td className="nowrap">{formatMonth(row.month)}</td>
              <td className="nowrap">{PRODUCER_EMAIL_LABELS[row.type]}</td>
              <td className="number">{row.sent}</td>
              <td className="number">{row.clicked}</td>
              <td className="number">{row.products}</td>
              <td className="number">{row.republished}</td>
              <td className="number">{formatRate(row.republished, row.products)}</td>
              <td className="nowrap">{formatDurations(row.durations)}</td>
            </tr>
          ))}
        </tbody>
      </Table>
    )}

    <SubTitle>Par producteur</SubTitle>
    {relaunch.producers.length === 0 ? (
      <Text>Aucun producteur relancé pour le moment.</Text>
    ) : (
      <RelaunchProducersTable producers={relaunch.producers} />
    )}
  </Section>
)

export const Dashboard = () => {
  const { loading: authLoading } = useUser()
  const [data, setData] = useState<DashboardResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [shortenMessage, setShortenMessage] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setData(await api.get<DashboardResponse>("dashboard"))
    } catch {
      setError("Impossible de charger le tableau de bord, veuillez réessayer")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // L'authentification doit être résolue pour que l'appel porte le token (sinon 403).
    if (authLoading) {
      return
    }
    fetchData()
  }, [authLoading, fetchData])

  return (
    <Layout title="Tableau de bord" noindex fullWidth>
      <Container>
        <PageTitle>Tableau de bord</PageTitle>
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
            <Columns>
              <Section>
                <SectionTitle>Créneaux</SectionTitle>
                <Totals>
                  <Total>
                    <strong>{data.slots.upcoming}</strong>
                    créneaux à venir
                  </Total>
                  <Total>
                    <strong>{data.slots.past}</strong>
                    créneaux passés
                  </Total>
                </Totals>
                <ProducerList
                  items={data.slots.producers}
                  isActive={(producer) => producer.upcoming + producer.past > 0}
                  head={
                    <tr>
                      <th>Producteur</th>
                      <th className="number">À venir</th>
                      <th className="number">Passés</th>
                    </tr>
                  }
                  renderRow={(producer) => <ProducerSlotsRow key={producer.uid} producer={producer} />}
                  inactiveLabel={(count) => `${count} producteur${count > 1 ? "s" : ""} sans créneau`}
                />
              </Section>

              <Section>
                <SectionTitle>Suivis</SectionTitle>
                <Totals>
                  <Total>
                    <strong>{data.follows.total}</strong>
                    suivis au total
                  </Total>
                </Totals>
                <ProducerList
                  items={data.follows.producers}
                  isActive={(producer) => producer.followers > 0}
                  head={
                    <tr>
                      <th>Producteur</th>
                      <th className="number">Suiveurs</th>
                    </tr>
                  }
                  renderRow={(producer) => (
                    <tr key={producer.uid}>
                      <td>
                        <Link href={`/producteur/${producer.uid}`}>{producer.name}</Link>
                      </td>
                      <td className="number">{producer.followers}</td>
                    </tr>
                  )}
                  inactiveLabel={(count) => `${count} producteur${count > 1 ? "s" : ""} sans suiveur`}
                />
              </Section>
            </Columns>

            <Section>
              <SectionTitle>Annonces</SectionTitle>
              <ShortenPublications message={shortenMessage} setMessage={setShortenMessage} onDone={fetchData} />
              <ProductsTable products={data.products} />
            </Section>

            <RelaunchSection relaunch={data.relaunch} />
          </>
        )}
      </Container>
    </Layout>
  )
}

export default Dashboard
