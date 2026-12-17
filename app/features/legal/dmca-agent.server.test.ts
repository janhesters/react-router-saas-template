import { describe, expect, test } from "vitest";

import { getDmcaAgentFromEnv } from "./dmca-agent.server";

describe("getDmcaAgentFromEnv()", () => {
  test("given: no DMCA environment variables set, should: return unconfigured", () => {
    const actual = getDmcaAgentFromEnv({});
    const expected = { isConfigured: false };

    expect(actual).toEqual(expected);
  });

  test("given: only partial DMCA environment variables set, should: return unconfigured", () => {
    const actual = getDmcaAgentFromEnv({
      DMCA_AGENT_EMAIL: "dmca@example.com",
      DMCA_AGENT_NAME: "Copyright Agent",
    });
    const expected = { isConfigured: false };

    expect(actual).toEqual(expected);
  });

  test("given: all required DMCA environment variables set, should: return configured agent info", () => {
    const actual = getDmcaAgentFromEnv({
      DMCA_AGENT_ADDRESS: "123 Market St, San Francisco, CA 94105",
      DMCA_AGENT_EMAIL: "dmca@example.com",
      DMCA_AGENT_NAME: "Copyright Agent",
      DMCA_AGENT_ORGANIZATION: "Example Inc.",
      DMCA_AGENT_PHONE: "+1-415-555-0199",
    });
    const expected = {
      address: "123 Market St, San Francisco, CA 94105",
      email: "dmca@example.com",
      isConfigured: true,
      name: "Copyright Agent",
      organization: "Example Inc.",
      phone: "+1-415-555-0199",
    };

    expect(actual).toEqual(expected);
  });
});
