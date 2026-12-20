import type { Route } from "./+types/dmca";
import { Footer } from "~/features/landing/footer";
import { Header } from "~/features/landing/header";
import { getDmcaAgentFromEnv } from "~/features/legal/dmca-agent.server";
import { DmcaPolicyPage } from "~/features/legal/dmca-policy-page";
import { getInstance } from "~/features/localization/i18next-middleware.server";
import { getPageTitle } from "~/utils/get-page-title.server";

export function loader({ context }: Route.LoaderArgs) {
  const i18n = getInstance(context);

  return {
    dmcaAgent: getDmcaAgentFromEnv(),
    pageTitle: getPageTitle(i18n.t.bind(i18n), "legal:dmca.pageTitle"),
  };
}

export const meta: Route.MetaFunction = ({ loaderData }) => [
  { title: loaderData?.pageTitle },
];

export default function DmcaRoute({ loaderData }: Route.ComponentProps) {
  return (
    <>
      <Header />
      <main>
        <DmcaPolicyPage dmcaAgent={loaderData.dmcaAgent} />
      </main>
      <Footer />
    </>
  );
}
