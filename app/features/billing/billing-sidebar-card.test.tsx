import { formatDate } from "date-fns";
import { describe, expect, test } from "vitest";

import type { BillingSidebarCardProps } from "./billing-sidebar-card";
import { BillingSidebarCard } from "./billing-sidebar-card";
import { TEST_PLAN_PRICES } from "~/test/billing-test-prices";
import { createRoutesStub, render, screen } from "~/test/react-test-utils";
import type { Factory } from "~/utils/types";

const createProps: Factory<BillingSidebarCardProps> = ({
  createSubscriptionModalProps = {
    currentSeats: 1,
    planLimits: {
      high: 25,
      low: 1,
      mid: 10,
    },
    planPrices: TEST_PLAN_PRICES,
    termsUrl: "https://example.com/terms",
  },
  showButton = true,
  state = "trialing",
  trialEndDate = new Date("2024-12-31"),
} = {}) => ({ createSubscriptionModalProps, showButton, state, trialEndDate });

describe("BillingSidebarCard component", () => {
  test("given: a trial organization and missing terms, should: disable the subscription action in the sidebar", () => {
    const props = createProps({
      createSubscriptionModalProps: {
        currentSeats: 1,
        planLimits: { high: 25, low: 1, mid: 10 },
        planPrices: TEST_PLAN_PRICES,
        termsUrl: null,
      },
    });
    const RouterStub = createRoutesStub([
      { Component: () => <BillingSidebarCard {...props} />, path: "/test" },
    ]);
    render(<RouterStub initialEntries={["/test"]} />);
    expect(
      screen.getByText("Paid checkout is currently unavailable."),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: /add payment information/i }),
    ).toBeDisabled();
  });

  test("given: free trial is active, should: show active trial message with end date and correct button text", () => {
    const props = createProps({
      state: "trialing",
      trialEndDate: new Date("2024-12-31"),
    });
    const path = "/test";
    const RouterStub = createRoutesStub([
      { Component: () => <BillingSidebarCard {...props} />, path },
    ]);

    render(<RouterStub initialEntries={[path]} />);

    // Title and date
    expect(screen.getByText(/business plan \(trial\)/i)).toBeInTheDocument();
    expect(
      screen.getByText(
        new RegExp(formatDate(props.trialEndDate, "MMMM dd, yyyy"), "i"),
      ),
    ).toBeInTheDocument();

    // Button text for active trial
    const button = screen.getByRole("button", {
      name: /add payment information/i,
    });
    expect(button).toBeInTheDocument();
  });

  test("given: free trial has ended, should: show trial ended message with end date and correct button text", () => {
    const props = createProps({
      state: "trialEnded",
      trialEndDate: new Date("2024-12-31"),
    });
    const path = "/test";
    const RouterStub = createRoutesStub([
      { Component: () => <BillingSidebarCard {...props} />, path },
    ]);

    render(<RouterStub initialEntries={[path]} />);

    // Title and date
    expect(screen.getByText(/business plan \(trial\)/i)).toBeInTheDocument();
    expect(
      screen.getByText(
        new RegExp(formatDate(props.trialEndDate, "MMMM dd, yyyy"), "i"),
      ),
    ).toBeInTheDocument();

    // Button text for ended trial
    const button = screen.getByRole("button", { name: /resume subscription/i });
    expect(button).toBeInTheDocument();
  });

  test("given: showButton is false, should: not show manage subscription button", () => {
    const props = createProps({ showButton: false });
    const path = "/test";
    const RouterStub = createRoutesStub([
      { Component: () => <BillingSidebarCard {...props} />, path },
    ]);

    render(<RouterStub initialEntries={[path]} />);

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  test("given: state is cancelled, should: show cancelled message", () => {
    const props = createProps({ state: "cancelled" });
    const path = "/test";
    const RouterStub = createRoutesStub([
      { Component: () => <BillingSidebarCard {...props} />, path },
    ]);

    render(<RouterStub initialEntries={[path]} />);

    // Cancelled message
    expect(screen.getByText(/subscription inactive/i)).toBeInTheDocument();
    expect(
      screen.getByText(/renew to keep using the app/i),
    ).toBeInTheDocument();

    // Button text for ended trial
    const button = screen.getByRole("button", { name: /choose plan/i });
    expect(button).toBeInTheDocument();
  });
});
