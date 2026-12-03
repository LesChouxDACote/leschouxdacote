import styled from "@emotion/styled"
import SearchBar, { BioSwitchLabelContainer } from "src/components/SearchBar"
import { COLORS, LAYOUT, RADIUS, SIZES } from "src/constants"

// Haut de la page d'accueil (titre, introduction, recherche), suivi de la présentation (src/components/Landing).
// Le logo et la recherche sont dans le header ; la recherche de la page ne s'affiche que là où le header masque
// la sienne (en dessous de LAYOUT.tablet, cf. Middle dans src/layout/header.tsx).

const Title = styled.h1`
  text-align: center;
  font-size: ${SIZES.title}px;
  font-weight: 500;
  @media (max-width: ${LAYOUT.mobile}px) {
    font-size: ${SIZES.regular}px;
    margin: 0.5em -16px;
  }
`
const Introduction = styled.p`
  text-align: center;
  font-size: ${SIZES.subtitle}px;
  strong,
  b {
    color: ${COLORS.green};
  }
  @media (max-width: ${LAYOUT.mobile}px) {
    font-size: ${SIZES.regular}px;
    margin: 0.5em -16px;
  }
`
const SearchGroup = styled(SearchBar)`
  margin: 5vh auto;
  text-align: center;
  @media (min-width: ${LAYOUT.tablet + 1}px) {
    display: none;
  }

  input {
    padding: 16px 32px;
    font-size: ${SIZES.subtitle}px;
    box-shadow: 0px 3px 6px ${COLORS.shadow.light};
    @media (max-width: ${LAYOUT.mobile}px) {
      padding: 12px 16px;
      font-size: ${SIZES.regular}px;
      margin: 8px 0;
    }
  }
  button {
    height: 48px;
    @media (max-width: ${LAYOUT.mobile}px) {
      width: auto;
      display: inline-flex;
      margin: 8px auto;
      padding: 0 20px;
      box-shadow: 0px 3px 6px ${COLORS.shadow.light};
      justify-content: space-between;
      order: 2; // Move below the "bio" switch
      span {
        display: block;
        font-size: ${SIZES.regular}px;
        margin-right: 16px;
      }
      svg {
        width: auto;
      }
    }
    @media (min-width: ${LAYOUT.mobile}px) {
      width: 48px;
      right: 10px;
      top: 7px;
    }
  }
  ${BioSwitchLabelContainer} {
    @media (max-width: ${LAYOUT.mobile}px) {
      order: 1; // Move above the submit button
      background: ${COLORS.white};
      box-shadow: 0px 3px 6px ${COLORS.shadow.light};
      border-radius: ${RADIUS}px;
      margin: 8px auto;
      padding-left: 20px;
    }
    @media (min-width: ${LAYOUT.mobile}px) {
      margin-top: 12px;
    }

    .MuiFormControlLabel-label {
      font-weight: 300;
      font-size: ${SIZES.subtitle}px;
    }
  }
`

const HomeHero = () => (
  <>
    <Title>Vente directe : Le circuit plus court des produits alimentaires</Title>
    <Introduction>
      <strong>Producteurs de produits alimentaires</strong>, augmentez vos <strong>ventes directes</strong> en publiant
      gratuitement des annonces.
      <br />
      <b>Acheteurs</b>, découvrez les <strong>produits locaux en circuit court </strong> près de chez vous.
    </Introduction>
    <SearchGroup />
  </>
)

export default HomeHero
