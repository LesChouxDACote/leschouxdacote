import HelpPage, { Ui } from "src/components/HelpPage"
import Link from "src/components/Link"
import { getHelpHref } from "src/constants/aide"

const BookHelpPage = () => (
  <HelpPage title="Réserver un produit">
    <p>
      Quand un producteur propose des créneaux de retrait, un bouton <Ui>Réserver</Ui> apparaît sur son annonce.
    </p>
    <ol>
      <li>
        Cliquez sur <Ui>Réserver</Ui>. Pas besoin de compte : le formulaire s&apos;ouvre directement.
      </li>
      <li>
        Choisissez un créneau. Ceux marqués <Ui>(complet)</Ui> ne sont plus disponibles.
      </li>
      <li>Lisez les consignes du producteur, affichées sous les créneaux.</li>
      <li>
        Sans compte, indiquez votre prénom et votre nom. Puis, dans tous les cas, la quantité, votre téléphone et votre
        e-mail.
      </li>
      <li>
        Cliquez sur <Ui>Valider la réservation</Ui>.
      </li>
    </ol>
    <p>
      Vous recevez aussitôt un e-mail récapitulatif : produit, créneau, quantité, adresse du retrait, consignes et
      coordonnées du producteur. Vérifiez vos courriers indésirables si vous ne le voyez pas.
    </p>

    <h2>Avec ou sans compte</h2>
    <p>
      <strong>Avec un compte</strong>, connectez-vous avant de réserver : vous retrouvez votre réservation dans{" "}
      <Ui>Mes réservations</Ui>, où vous pouvez la modifier ou l&apos;annuler. Sur l&apos;annonce, le bouton devient{" "}
      <Ui>Modifier ma réservation</Ui> : si vous réservez à nouveau, votre réservation est remplacée.
    </p>
    <p>
      <strong>Sans compte</strong>, l&apos;e-mail récapitulatif contient un lien <Ui>Annuler ma réservation</Ui>. Pour
      changer la quantité ou le créneau, contactez le producteur, ou annulez avec ce lien puis réservez à nouveau.
    </p>

    <h2>Une réservation par adresse e-mail</h2>
    <p>
      Sur une même annonce, une adresse e-mail ne peut servir qu&apos;à une seule réservation. Si elle a déjà servi, le
      message « Une réservation existe déjà avec cette adresse pour cette annonce » s&apos;affiche : contactez le
      producteur pour modifier votre réservation, ou annulez-la avec le lien reçu par e-mail puis réservez à nouveau.
    </p>

    <h2>Les e-mails que vous recevez</h2>
    <p>
      Avec ou sans compte, un e-mail vous est envoyé quand vous réservez, quand vous modifiez ou annulez votre
      réservation, et quand le producteur change la quantité réservée.
    </p>
    <p>
      Le paiement se fait directement avec le producteur, au moment du retrait (espèces, chèque, virement… selon ce
      qu&apos;il accepte).
    </p>
    <p>
      Pour retrouver, modifier ou annuler vos réservations, consultez{" "}
      <Link href={getHelpHref("mes-reservations")}>Gérer ses réservations</Link>.
    </p>
  </HelpPage>
)

export default BookHelpPage
