import NextLink from "next/link"
import { LinkButton } from "src/components/Button"
import HomeHero from "src/components/HomeHero"
import { CallToAction, Feature, Features, LandingSection, Lead, SecondaryLine, Steps } from "src/components/Landing"
import PopularProducts from "src/components/PopularProducts"
import Layout from "src/layout"

const HomePage = () => {
  return (
    <Layout regionsMenu>
      <HomeHero />
      <PopularProducts />

      <LandingSection>
        <Lead>
          <strong>Les Choux d&apos;à Côté</strong>, ce sont des <strong>petites annonces alimentaires</strong> qui
          mettent en relation directe les producteurs et les acheteurs d&apos;une même région, sans intermédiaire ni
          commission.
        </Lead>
      </LandingSection>

      <LandingSection>
        <h2>Pourquoi publier ici ?</h2>
        <Features>
          <Feature>
            <h3>Des annonces gratuites</h3>
            <p>Publiez autant d&apos;annonces que vous voulez, sans abonnement ni commission sur vos ventes.</p>
          </Feature>
          <Feature>
            <h3>Visible près de chez vous</h3>
            <p>Vos produits apparaissent sur la carte, devant les acheteurs qui cherchent autour d&apos;eux.</p>
          </Feature>
          <Feature>
            <h3>Vos abonnés prévenus</h3>
            <p>Les acheteurs qui vous suivent sont avertis dès que vous publiez une nouvelle annonce.</p>
          </Feature>
          <Feature>
            <h3>Réservations sur créneaux</h3>
            <p>Proposez des créneaux de retrait : les acheteurs réservent, vous savez qui vient et quand.</p>
          </Feature>
        </Features>
      </LandingSection>

      <LandingSection>
        <h2>Comment ça marche ?</h2>
        <Steps>
          <li>
            <strong>Je m&apos;inscris</strong>
            Gratuitement, en quelques minutes.
          </li>
          <li>
            <strong>Je publie mon annonce</strong>
            Mes produits, leur prix, une photo et où les trouver.
          </li>
          <li>
            <strong>Les acheteurs me contactent</strong>
            Nous échangeons en direct, sans intermédiaire.
          </li>
        </Steps>
      </LandingSection>

      <CallToAction>
        <LinkButton href="/inscription" $variant="green">
          Je suis producteur, je m&apos;inscris gratuitement
        </LinkButton>
      </CallToAction>

      <SecondaryLine>
        Vous cherchez des produits locaux ?{" "}
        <NextLink href="/recherche">Découvrez les annonces près de chez vous</NextLink>
      </SecondaryLine>
    </Layout>
  )
}

export default HomePage
