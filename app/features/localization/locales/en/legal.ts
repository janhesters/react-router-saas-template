export default {
  dmca: {
    agentCard: {
      addressLabel: "Mailing address",
      description:
        "Send written notifications of claimed copyright infringement involving user-uploaded content (such as profile avatars and organization logos) to our designated copyright agent under 17 U.S.C. § 512(c)(2).",
      emailLabel: "Email",
      nameLabel: "Agent name",
      organizationLabel: "Organization",
      phoneLabel: "Phone",
      title: "Designated Copyright Agent",
      unconfiguredAlertDescription:
        "No DMCA Designated Agent has been configured for this deployment. Before launching with user uploads, register a designated agent with the U.S. Copyright Office at <directory>dmca.copyright.gov</directory> (renewed every 3 years) and set DMCA_AGENT_NAME, DMCA_AGENT_ADDRESS, DMCA_AGENT_EMAIL, and DMCA_AGENT_PHONE.",
      unconfiguredAlertTitle: "DMCA Designated Agent not yet configured",
    },
    counterNotice: {
      description:
        "If you believe uploaded material was removed or disabled by mistake or misidentification, you may submit a written counter-notification to our Designated Copyright Agent containing your signature, identification of the removed material and its prior location, a statement under penalty of perjury that the removal was a mistake or misidentification, and your contact information and consent to federal district court jurisdiction under 17 U.S.C. § 512(g)(3).",
      title: "Counter-Notification",
    },
    description:
      "We respect intellectual property rights and respond to valid notices of alleged copyright infringement in accordance with the Digital Millennium Copyright Act (17 U.S.C. § 512).",
    heading: "DMCA Copyright Policy & Designated Agent",
    pageTitle: "DMCA Policy",
    repeatInfringers: {
      description:
        "In accordance with 17 U.S.C. § 512(i), we adopt and reasonably implement a policy that provides for the termination in appropriate circumstances of user accounts or organizations determined to be repeat infringers.",
      title: "Repeat Infringer Policy",
    },
    takedownNotice: {
      description:
        "Under 17 U.S.C. § 512(c)(3), a valid written notification of claimed infringement must include substantially all of the following:",
      items: [
        "A physical or electronic signature of a person authorized to act on behalf of the owner of an exclusive right that is allegedly infringed.",
        "Identification of the copyrighted work claimed to have been infringed, or a representative list of such works.",
        "Identification of the material that is claimed to be infringing and information reasonably sufficient to permit us to locate the material (such as the exact URL).",
        "Information reasonably sufficient to permit us to contact you, such as an address, telephone number, and email address.",
        "A statement that you have a good faith belief that use of the material in the manner complained of is not authorized by the copyright owner, its agent, or the law.",
        "A statement that the information in the notification is accurate, and under penalty of perjury, that you are authorized to act on behalf of the owner of an exclusive right that is allegedly infringed.",
      ],
      title: "Submitting a Takedown Notice",
    },
  },
};
