export type ConfiguredDmcaAgent = {
  address: string;
  email: string;
  isConfigured: true;
  name: string;
  organization?: string;
  phone: string;
};

export type DmcaAgentInfo = ConfiguredDmcaAgent | { isConfigured: false };

type DmcaEnv = Partial<
  Pick<
    NodeJS.ProcessEnv,
    | "DMCA_AGENT_ADDRESS"
    | "DMCA_AGENT_EMAIL"
    | "DMCA_AGENT_NAME"
    | "DMCA_AGENT_ORGANIZATION"
    | "DMCA_AGENT_PHONE"
  >
>;

/**
 * Reads the operator's registered DMCA designated agent contact details from
 * environment variables. Never falls back to placeholder contact details.
 *
 * @param env - Environment object (defaults to `process.env`).
 * @returns Configured agent details when all required fields are set, or
 * `{ isConfigured: false }`.
 */
export function getDmcaAgentFromEnv(env: DmcaEnv = process.env): DmcaAgentInfo {
  const address = env.DMCA_AGENT_ADDRESS?.trim();
  const email = env.DMCA_AGENT_EMAIL?.trim();
  const name = env.DMCA_AGENT_NAME?.trim();
  const organization = env.DMCA_AGENT_ORGANIZATION?.trim() || undefined;
  const phone = env.DMCA_AGENT_PHONE?.trim();

  if (!address || !email || !name || !phone) {
    return { isConfigured: false };
  }

  return {
    address,
    email,
    isConfigured: true,
    name,
    organization,
    phone,
  };
}
