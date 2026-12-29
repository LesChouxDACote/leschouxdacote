import type { Producer, PublicProducer } from "src/types/model"

// La fiche d'un compte contient aussi des données privées (nom et prénom, producteurs suivis, abonnés, droits…) et
// les props d'une page sont lisibles dans son code source : seuls les champs affichés par les pages en sortent.
// Valeur absente : chaîne vide, Next ne sérialise pas `undefined`.
export const toPublicProducer = ({ objectID, name, address, description, email, phone }: Producer): PublicProducer => ({
  objectID,
  name: name ?? "",
  address: address ?? "",
  description: description ?? "",
  email: email ?? "",
  phone: phone ?? "",
})
