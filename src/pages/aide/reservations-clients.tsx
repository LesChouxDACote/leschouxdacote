import HelpPage, { Ui } from "src/components/HelpPage"

const CustomerBookingsHelpPage = () => (
  <HelpPage title="Suivre les réservations de ses clients">
    <p>
      Ouvrez votre annonce depuis <Ui>Mes annonces</Ui>. Dans la partie <Ui>Créneaux</Ui>, sous chaque créneau réservé,
      cliquez sur <Ui>Voir les réservations</Ui>.
    </p>
    <ul>
      <li>Pour chaque client : son nom, son téléphone, son e-mail, la date de réservation et la quantité.</li>
      <li>En bas : le total réservé par rapport au stock du créneau.</li>
    </ul>
    <p>
      Vous recevez aussi un e-mail à chaque nouvelle réservation, modification ou annulation, avec les coordonnées du
      client.
    </p>

    <h2>Clients sans compte</h2>
    <p>
      Vos clients peuvent réserver sans créer de compte : ils donnent leur prénom, leur nom, leur téléphone et leur
      e-mail. Ils apparaissent dans la liste comme les autres, avec la mention <Ui>(sans compte)</Ui>. Ils reçoivent un
      e-mail récapitulatif avec un lien pour annuler eux-mêmes. Pour changer leur réservation, ils vous contactent :
      vous pouvez alors corriger la quantité comme ci-dessous.
    </p>
    <p>Une même adresse e-mail ne peut servir qu&apos;à une seule réservation par annonce.</p>

    <h2>Corriger une quantité</h2>
    <p>
      Sur un créneau à venir, changez la quantité d&apos;un client, puis cliquez sur <Ui>Enregistrer</Ui>. Le client
      reçoit automatiquement un e-mail avec la nouvelle quantité.
    </p>

    <h2>Créneaux passés ou retirés</h2>
    <p>
      Les créneaux passés sont regroupés sous <Ui>Créneaux passés</Ui>. Les réservations d&apos;un créneau retiré de
      l&apos;annonce restent affichées à part, pour que vous puissiez contacter les clients.
    </p>
  </HelpPage>
)

export default CustomerBookingsHelpPage
