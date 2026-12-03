import { USER_ROLE } from "src/constants"
import type { User } from "src/types/model"

export const isFollowed = (producerUid: string, currentUser: User | null) => {
  if (!currentUser || !currentUser.followedProducers) {
    return false
  }
  return Boolean(currentUser.followedProducers[producerUid])
}

// Département d'une adresse (« 1 Pl. du Capitole, 31000 Toulouse » → « 31 »), comme getDpt pour les annonces :
// les deux premiers chiffres du code postal
export const getDptFromAddress = (address?: string | null) => {
  const postCode = address?.match(/\b\d{5}\b/)
  return postCode ? postCode[0].slice(0, 2) : null
}

export const getName = (user: User | null) => {
  if (!user) {
    return ""
  }
  if (user.role === USER_ROLE.PRODUCER) {
    return user.name
  }
  return `${user.firstname} ${user.lastname}`
}
