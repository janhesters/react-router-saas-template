import { describe, expect, test } from "vitest";

import { DmcaPolicyPage } from "./dmca-policy-page";
import { createRoutesStub, render, screen } from "~/test/react-test-utils";

describe("DmcaPolicyPage component", () => {
  test("given: an unconfigured DMCA agent, should: show the setup alert linking to dmca.copyright.gov and statutory notice requirements", () => {
    const RouterStub = createRoutesStub([
      {
        Component: () => <DmcaPolicyPage dmcaAgent={{ isConfigured: false }} />,
        path: "/dmca",
      },
    ]);

    render(<RouterStub initialEntries={["/dmca"]} />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /dmca copyright policy & designated agent/i,
      }),
    ).toBeVisible();
    expect(
      screen.getByText(/dmca designated agent not yet configured/i),
    ).toBeVisible();
    expect(
      screen.getByRole("link", { name: /dmca\.copyright\.gov/i }),
    ).toHaveAttribute("href", "https://dmca.copyright.gov");
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: /submitting a takedown notice/i,
      }),
    ).toBeVisible();
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: /repeat infringer policy/i,
      }),
    ).toBeVisible();
  });

  test("given: a configured DMCA agent, should: publish the agent contact details with mailto and tel links", () => {
    const RouterStub = createRoutesStub([
      {
        Component: () => (
          <DmcaPolicyPage
            dmcaAgent={{
              address: "123 Market St, Suite 400, San Francisco, CA 94105",
              email: "dmca@example.com",
              isConfigured: true,
              name: "Jane Doe",
              organization: "Example Inc.",
              phone: "+1-415-555-0199",
            }}
          />
        ),
        path: "/dmca",
      },
    ]);

    render(<RouterStub initialEntries={["/dmca"]} />);

    expect(
      screen.queryByText(/dmca designated agent not yet configured/i),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Jane Doe")).toBeVisible();
    expect(screen.getByText("Example Inc.")).toBeVisible();
    expect(
      screen.getByText("123 Market St, Suite 400, San Francisco, CA 94105"),
    ).toBeVisible();
    expect(
      screen.getByRole("link", { name: "dmca@example.com" }),
    ).toHaveAttribute("href", "mailto:dmca@example.com");
    expect(
      screen.getByRole("link", { name: "+1-415-555-0199" }),
    ).toHaveAttribute("href", "tel:+1-415-555-0199");
  });
});
