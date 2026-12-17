export default {
  dmca: {
    agentCard: {
      addressLabel: "Postanschrift",
      description:
        "Sende schriftliche Mitteilungen über mutmaßliche Urheberrechtsverletzungen durch von Nutzern hochgeladene Inhalte (wie Profilavatare und Organisationslogos) gemäß 17 U.S.C. § 512(c)(2) an unseren benannten DMCA-Vertreter.",
      emailLabel: "E-Mail",
      nameLabel: "Name des Vertreters",
      organizationLabel: "Organisation",
      phoneLabel: "Telefon",
      title: "Benannter DMCA-Urheberrechtsvertreter",
      unconfiguredAlertDescription:
        "Für diese Bereitstellung ist noch kein DMCA-Vertreter konfiguriert. Registriere vor dem Start mit Nutzer-Uploads einen benannten Vertreter beim U.S. Copyright Office unter <directory>dmca.copyright.gov</directory> (alle 3 Jahre zu erneuern) und setze DMCA_AGENT_NAME, DMCA_AGENT_ADDRESS, DMCA_AGENT_EMAIL und DMCA_AGENT_PHONE.",
      unconfiguredAlertTitle: "DMCA-Vertreter noch nicht konfiguriert",
    },
    counterNotice: {
      description:
        "Wenn du glaubst, dass hochgeladene Inhalte irrtümlich oder aufgrund einer Fehlzuordnung entfernt oder deaktiviert wurden, kannst du eine schriftliche Gegendarstellung gemäß 17 U.S.C. § 512(g)(3) an unseren benannten Urheberrechtsvertreter senden.",
      title: "Gegendarstellung",
    },
    description:
      "Wir respektieren geistiges Eigentum und reagieren auf gültige Meldungen mutmaßlicher Urheberrechtsverletzungen gemäß dem Digital Millennium Copyright Act (17 U.S.C. § 512).",
    heading: "DMCA-Urheberrechtsrichtlinie & Benannter Vertreter",
    pageTitle: "DMCA-Richtlinie",
    repeatInfringers: {
      description:
        "Gemäß 17 U.S.C. § 512(i) wenden wir eine Richtlinie an, die unter geeigneten Umständen die Kündigung von Benutzerkonten oder Organisationen vorsieht, die wiederholt Urheberrechte verletzen.",
      title: "Richtlinie für wiederholte Verstöße",
    },
    takedownNotice: {
      description:
        "Gemäß 17 U.S.C. § 512(c)(3) muss eine gültige schriftliche Mitteilung über eine mutmaßliche Urheberrechtsverletzung im Wesentlichen Folgendes enthalten:",
      items: [
        "Eine physische oder elektronische Unterschrift einer Person, die befugt ist, im Namen des Inhabers eines angeblich verletzten Exklusivrechts zu handeln.",
        "Identifizierung des urheberrechtlich geschützten Werks, das angeblich verletzt wurde, oder eine repräsentative Liste solcher Werke.",
        "Identifizierung des angeblich rechtsverletzenden Materials sowie hinreichende Informationen, um das Material aufzufinden (z. B. die genaue URL).",
        "Hinreichende Kontaktinformationen, wie Postanschrift, Telefonnummer und E-Mail-Adresse.",
        "Eine Erklärung, dass du in gutem Glauben davon ausgehst, dass die beanstandete Nutzung nicht durch den Urheberrechtsinhaber, dessen Vertreter oder das Gesetz autorisiert ist.",
        "Eine Erklärung, dass die Angaben in der Mitteilung richtig sind, sowie eine eidesstattliche Erklärung, dass du befugt bist, im Namen des Rechteinhabers zu handeln.",
      ],
      title: "Einreichen einer Takedown-Meldung",
    },
  },
} satisfies typeof import("../en/legal").default;
