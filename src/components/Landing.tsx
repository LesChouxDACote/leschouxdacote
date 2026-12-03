import styled from "@emotion/styled"
import { COLORS, LAYOUT, RADIUS, SIZES } from "src/constants"

// Blocs de présentation (type landing page) affichés sous le haut de la page d'accueil

export const LandingSection = styled.section`
  background-color: ${COLORS.white};
  border: 1px solid ${COLORS.border};
  border-radius: ${RADIUS}px;
  padding: 24px 32px;
  margin: 32px 0;
  h2 {
    margin-top: 0;
    text-align: center;
    font-size: ${SIZES.subtitle}px;
    color: ${COLORS.green};
  }
  @media (max-width: ${LAYOUT.mobile}px) {
    padding: 16px;
    margin: 24px 0;
  }
`
export const Lead = styled.p`
  text-align: center;
  font-size: ${SIZES.subtitle}px;
  margin: 0;
  strong {
    color: ${COLORS.green};
  }
  @media (max-width: ${LAYOUT.mobile}px) {
    font-size: ${SIZES.regular}px;
  }
`
export const Features = styled.div<{ $columns?: number }>`
  display: grid;
  grid-template-columns: repeat(${({ $columns }) => $columns || 4}, 1fr);
  gap: 16px;
  @media (max-width: ${LAYOUT.mobile}px) {
    grid-template-columns: 1fr;
  }
`
export const Feature = styled.div`
  background-color: ${COLORS.background.success};
  border-radius: ${RADIUS}px;
  padding: 16px;
  h3 {
    margin: 0 0 8px;
    font-size: ${SIZES.regular}px;
    color: ${COLORS.green};
  }
  p {
    margin: 0;
  }
`
export const CallToAction = styled.div`
  text-align: center;
  margin: 32px 0;
  a {
    font-size: ${SIZES.subtitle}px;
    padding: 12px 24px;
    @media (max-width: ${LAYOUT.mobile}px) {
      font-size: ${SIZES.regular}px;
    }
  }
`
export const Steps = styled.ol`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
  list-style: none;
  counter-reset: step;
  padding: 0;
  margin: 0;
  text-align: center;
  li {
    counter-increment: step;
  }
  li::before {
    content: counter(step);
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    margin: 0 auto 8px;
    border-radius: 50%;
    background-color: ${COLORS.green};
    color: ${COLORS.white};
    font-size: ${SIZES.subtitle}px;
  }
  strong {
    display: block;
    margin-bottom: 4px;
  }
  @media (max-width: ${LAYOUT.mobile}px) {
    grid-template-columns: 1fr;
  }
`
export const SecondaryLine = styled.p`
  text-align: center;
  color: ${COLORS.muted};
  background-color: ${COLORS.white};
  border-radius: ${RADIUS}px;
  padding: 8px 16px;
  width: fit-content;
  max-width: 100%;
  margin: 16px auto 48px;
  a {
    color: ${COLORS.green};
    text-decoration: underline;
  }
`
