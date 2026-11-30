import styled from "@emotion/styled"
import { useCallback, useEffect, useState } from "react"
import { Button } from "src/components/Button"
import Link from "src/components/Link"
import Loader from "src/components/Loader"
import { Text } from "src/components/Text"
import { COLORS, LAYOUT, RADIUS, SIZES } from "src/constants"
import api from "src/helpers/api"
import { useUser } from "src/helpers/auth"
import { formatSlotHeading } from "src/helpers/date"
import Layout from "src/layout"
import type { DashboardProducerSlots, DashboardProduct, DashboardResponse } from "src/models/Dashboard"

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
const SubTitle = styled.h3`
  margin: 25px 0 10px;
  font-size: ${SIZES.regular}px;
  font-weight: 500;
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
                      <Link href={`/annonce/${slot.productId}`}>{slot.productTitle}</Link>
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

const TopViewed = ({ products }: { products: DashboardProduct[] }) =>
  products.length === 0 ? (
    <Text>Aucune annonce.</Text>
  ) : (
    <Table>
      <thead>
        <tr>
          <th className="number">#</th>
          <th>Annonce</th>
          <th>Producteur</th>
          <th className="number">Vues</th>
        </tr>
      </thead>
      <tbody>
        {products.map((product, index) => (
          <tr key={product.objectID}>
            <td className="number">{index + 1}</td>
            <td>
              <Link href={`/annonce/${product.objectID}`}>{product.title}</Link>
            </td>
            <td>{product.producer}</td>
            <td className="number">{product.views}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  )

export const Dashboard = () => {
  const { loading: authLoading } = useUser()
  const [data, setData] = useState<DashboardResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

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
              <Table>
                <thead>
                  <tr>
                    <th>Producteur</th>
                    <th className="number">À venir</th>
                    <th className="number">Passés</th>
                  </tr>
                </thead>
                <tbody>
                  {data.slots.producers.map((producer) => (
                    <ProducerSlotsRow key={producer.uid} producer={producer} />
                  ))}
                </tbody>
              </Table>
            </Section>

            <Section>
              <SectionTitle>Suivis</SectionTitle>
              <Totals>
                <Total>
                  <strong>{data.follows.total}</strong>
                  suivis au total
                </Total>
              </Totals>
              <Table>
                <thead>
                  <tr>
                    <th>Producteur</th>
                    <th className="number">Suiveurs</th>
                  </tr>
                </thead>
                <tbody>
                  {data.follows.producers.map((producer) => (
                    <tr key={producer.uid}>
                      <td>
                        <Link href={`/producteur/${producer.uid}`}>{producer.name}</Link>
                      </td>
                      <td className="number">{producer.followers}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Section>

            <Section>
              <SectionTitle>Annonces les plus vues</SectionTitle>
              <SubTitle>Toutes les annonces</SubTitle>
              <TopViewed products={data.topViewed} />
              <SubTitle>Annonces en ligne</SubTitle>
              <TopViewed products={data.topViewedOnline} />
            </Section>
          </>
        )}
      </Container>
    </Layout>
  )
}

export default Dashboard
