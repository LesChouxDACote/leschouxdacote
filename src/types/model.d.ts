import { USER_ROLE } from "src/constants"
import { Slot } from "src/pages/compte/producteur/annonce"

interface AuthUser {
  uid: string
  email: string
  name: string
}

interface Identified {
  objectID: string
  created: number // timestamp in ms
  updated?: number // timestamp in ms
}

type Registering<T> = Omit<T, "objectID" | "updated">
type Updating<T> = Omit<T, "objectID" | "created">

type Unit = "g" | "kg" | "l" | "u"

interface Geoloc {
  lat: number
  lng: number
}

interface FollowedProducer {
  emailAlert: boolean
  // data fan-out:
  name?: string
  address?: string
}
interface Follower {
  emailAlert: boolean
}
// Abonné tel que le producteur le voit (GET /api/follow)
interface FollowerInfo {
  objectID: string
  firstname: string
  lastname: string
  email: string
}

interface BaseUser extends Identified {
  firstname: string
  lastname: string
  // _geoloc: Geoloc
  email: string
  followedProducers: Record<string, FollowedProducer>
  role: USER_ROLE
  isAdmin?: boolean
  newsletterUnsubscribed?: boolean
}
interface Buyer extends BaseUser {
  role: USER_ROLE.BUYER
}

interface Producer extends BaseUser {
  role: USER_ROLE.PRODUCER
  siret?: string
  name: string // company name
  address: string
  description: string
  phone: string
  followers?: Record<string, Follower>
  alertsExpired?: boolean // fin d'annonce, rappel avant la fin et relances après
  alertsReport?: boolean // bilan mensuel
}
type User = Buyer | Producer
// Ce qu'une page publique reçoit d'un producteur (toPublicProducer)
type PublicProducer = Pick<Producer, "objectID" | "name" | "address" | "description" | "email" | "phone">

// E-mail de relance envoyé à un producteur. Firestore collection "producerEmails" (top-level : refusée par défaut
// dans firestore.rules, lue et écrite uniquement par le SDK admin). Sert au suivi du tableau de bord.
interface ProducerEmail {
  objectID: string
  type: import("src/constants/relaunch").ProducerEmailType
  uid: string // producteur
  products: string[] // annonces proposées à la remise en ligne
  sent: number // timestamp in ms
  clickedAt?: number | null // premier clic sur un lien de l'e-mail
  republished?: Record<string, { at: number; days: number }> // annonce → remise en ligne depuis cet e-mail
  views?: Record<string, number> // bilan mensuel : vues de chaque annonce au moment de l'envoi
}

// Buyer reservation on a product slot. Firestore collection "bookings" (top-level: denied by
// default in firestore.rules, read/written only through /api/reservation). Never stored in the
// product doc: the ad page is statically generated and products are publicly readable.
// One active booking per buyer per product: the doc ID is `${productId}_${uid}`, so changing
// slot rewrites the same doc and frees the previous slot.
// Guest booking (buyer without an account): doc ID `${productId}_guest_${uuid}`, uid "" (kept out of
// "Mes réservations"), cancelled through the link of its e-mail (cancelToken, never sent to a client).
// One booking per e-mail address per product, guests and account holders alike.
interface Booking extends Identified {
  productId: string
  uid: string // user ID (buyer), "" for a guest
  slotDate: number // slot date, timestamp in ms (UTC midnight)
  heureDebut: string
  heureFin: string
  quantity: number
  phone: string
  email: string
  firstname: string // denormalized from users/{uid} at booking time, typed in by a guest
  lastname: string
  guest?: boolean
  cancelToken?: string // guest only: secret of the cancellation link
}

interface RegisteringUser extends Omit<Registering<Producer>, "siret"> {
  siret: string
  created: Date
  password: string
  nocheck?: boolean
}

interface UpdatingUser extends Omit<Updating<Producer>, "siret"> {
  updated: Date
}

interface Product extends Identified {
  uid: string // user ID (producer)
  title: string
  quantity: number | null
  unit: Unit | null
  price: number // total, in cents
  address: string
  _geoloc: Geoloc
  bio: boolean | null
  _tags: string[] | null
  placeId: string // from Google places
  city: string
  dpt: string
  description: string
  photo: string
  email: string | null
  phone: string | null
  published: number | null // timestamp in ms
  expires: number | null // timestamp in ms (null = disabled)
  views: number | null
  // data fan-out:
  producer: string // producer.name
  slots: readonly Slot[]
}

interface RegisteringProduct extends Omit<Registering<Product>, "dpt"> {
  dpt?: string // absent quand ni le champ envoyé ni le code postal de l'adresse ne donnent un département connu
  created: Date
  updated?: Date
  published?: Date
  expires: Date
  // RegisteringProduct n'est utilisé que côté serveur (API routes) : GeoPoint admin
  _geoloc: import("firebase-admin/firestore").GeoPoint
}

interface ProductPayload extends Omit<RegisteringProduct, "created" | "updated" | "expires" | "published" | "_geoloc"> {
  id?: string
  days: string
  lat: string
  lng: string
  _tags: any
}
