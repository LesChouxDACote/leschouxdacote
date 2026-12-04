import { sendDailyProducerEmails } from "src/helpers-api/producer-emails"

// Lancé chaque matin : rappel 3 jours avant la fin des annonces, e-mail de fin, relances 1 semaine et 1 mois après,
// et bilan mensuel le 1er du mois (cf. src/helpers-api/producer-emails.ts).
const handler = async () => {
  const results = await sendDailyProducerEmails()

  const failures = results.filter((result) => result.status === "rejected")
  console.log(results)
  if (failures.length) {
    console.error(`${failures.length} envoi(s) en échec`)
  }
}

handler()
  .then(() => {
    process.exit(0)
  })
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
