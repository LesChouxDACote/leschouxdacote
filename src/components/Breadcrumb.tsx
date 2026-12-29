import styled from "@emotion/styled"
import NextLink from "next/link"
import { COLORS, SIZES } from "src/constants"

const Nav = styled.nav`
  font-size: ${SIZES.small}px;
  color: ${COLORS.muted};
  ol {
    display: flex;
    flex-wrap: wrap;
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li + li::before {
    content: "›";
    margin: 0 8px;
  }
  a {
    color: ${COLORS.muted};
  }
`

export interface Crumb {
  name: string
  // absent : étape sans page (région) ou page courante
  href?: string
}

// Fil d'Ariane : la dernière étape est la page courante
const Breadcrumb = ({ items }: { items: Crumb[] }) => (
  <Nav aria-label="Fil d'Ariane">
    <ol>
      {items.map(({ name, href }, index) => (
        <li key={index} aria-current={index === items.length - 1 ? "page" : undefined}>
          {href ? <NextLink href={href}>{name}</NextLink> : name}
        </li>
      ))}
    </ol>
  </Nav>
)

export default Breadcrumb
