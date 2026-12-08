import { faker } from "@faker-js/faker";
import { createId } from "@paralleldrive/cuid2";
import type { Stripe } from "stripe";

import { createPopulatedOrganization } from "../organizations/organizations-factories.server";
import { createPopulatedUserAccount } from "../user-accounts/user-accounts-factories.server";
import { STRIPE_API_VERSION } from "./stripe-admin.server";
import {
  createStripeCheckoutSessionFactory,
  createStripeCustomerFactory,
  createStripePriceFactory,
  createStripeProductFactory,
  createStripeSubscriptionFactory,
  createStripeSubscriptionScheduleFactory,
} from "./stripe-factories.server";
import type { Factory } from "~/utils/types";

/**
 * Base factory for all Stripe.Event fields _except_ `data` & `type`.
 */
export const createStripeEventFactory: Factory<
  Omit<Stripe.Event, "data" | "type">
> = ({
  api_version = STRIPE_API_VERSION,
  created = Math.floor(faker.date.recent({ days: 10 }).getTime() / 1000),
  id = `evt_${createId()}`,
  livemode = false,
  object = "event",
  pending_webhooks = faker.number.int({ max: 5, min: 1 }),
  request = {
    id: null,
    idempotency_key: faker.string.uuid(),
  },
} = {}) => ({
  api_version,
  created,
  id,
  livemode,
  object,
  pending_webhooks,
  request,
});

export const createStripeCheckoutSessionCompletedEventFactory: Factory<
  Stripe.CheckoutSessionCompletedEvent
> = ({
  data = { object: createStripeCheckoutSessionFactory() },
  type = "checkout.session.completed",
  ...rest
} = {}) => ({ ...createStripeEventFactory(rest), data, type });

export const createStripeCustomerCreatedEventFactory: Factory<
  Stripe.CustomerCreatedEvent
> = ({
  data = { object: createStripeCustomerFactory() },
  type = "customer.created",
  ...rest
} = {}) => ({ ...createStripeEventFactory(rest), data, type });

export const createStripeCustomerDeletedEventFactory: Factory<
  Stripe.CustomerDeletedEvent
> = ({
  data = { object: createStripeCustomerFactory() },
  type = "customer.deleted",
  ...rest
} = {}) => ({ ...createStripeEventFactory(rest), data, type });

export const createStripeCustomerSubscriptionCreatedEventFactory: Factory<
  Stripe.CustomerSubscriptionCreatedEvent
> = ({
  data = {
    object: createStripeSubscriptionFactory({
      automatic_tax: {
        disabled_reason: null,
        enabled: true,
        liability: { type: "self" as const },
      },
      default_payment_method: `pm_${createId()}`,
      metadata: {
        organizationId: createPopulatedOrganization().id,
        organizationSlug: createPopulatedOrganization().slug,
        purchasedById: createPopulatedUserAccount().id,
      },
      payment_settings: {
        payment_method_options: {
          acss_debit: null,
          bancontact: null,
          card: {
            network: null,
            request_three_d_secure: "automatic" as const,
          },
          customer_balance: null,
          konbini: null,
          payto: null,
          pix: null,
          sepa_debit: null,
          upi: null,
          us_bank_account: null,
        },
        payment_method_types: null,
        save_default_payment_method:
          "off" as Stripe.Subscription.PaymentSettings.SaveDefaultPaymentMethod,
      },
    }),
  },
  type = "customer.subscription.created",
  ...rest
} = {}) => ({ ...createStripeEventFactory(rest), data, type });

export const createStripeCustomerSubscriptionDeletedEventFactory: Factory<
  Stripe.CustomerSubscriptionDeletedEvent
> = ({
  data = {
    object: createStripeSubscriptionFactory({
      canceled_at: Math.floor(Date.now() / 1000),
      ended_at: Math.floor(Date.now() / 1000),
      metadata: {
        organizationId: createPopulatedOrganization().id,
        purchasedById: createPopulatedUserAccount().id,
      },
      status: "canceled",
    }),
  },
  type = "customer.subscription.deleted",
  ...rest
} = {}) => ({ ...createStripeEventFactory(rest), data, type });

export const createStripeCustomerSubscriptionUpdatedEventFactory: Factory<
  Stripe.CustomerSubscriptionUpdatedEvent
> = ({
  data = {
    object: createStripeSubscriptionFactory({
      metadata: {
        organizationId: createPopulatedOrganization().id,
        purchasedById: createPopulatedUserAccount().id,
      },
    }),
  },
  type = "customer.subscription.updated",
  ...rest
} = {}) => ({ ...createStripeEventFactory(rest), data, type });

export const createStripeSubscriptionScheduleCreatedEventFactory: Factory<
  Stripe.SubscriptionScheduleCreatedEvent
> = ({
  data = { object: createStripeSubscriptionScheduleFactory() },
  type = "subscription_schedule.created",
  ...rest
} = {}) => ({ ...createStripeEventFactory(rest), data, type });

export const createStripePriceCreatedEventFactory: Factory<
  Stripe.PriceCreatedEvent
> = ({
  data = { object: createStripePriceFactory() },
  type = "price.created",
  ...rest
} = {}) => ({ ...createStripeEventFactory(rest), data, type });

export const createStripePriceDeletedEventFactory: Factory<
  Stripe.PriceDeletedEvent
> = ({
  data = { object: createStripePriceFactory() },
  type = "price.deleted",
  ...rest
} = {}) => ({ ...createStripeEventFactory(rest), data, type });

export const createStripePriceUpdatedEventFactory: Factory<
  Stripe.PriceUpdatedEvent
> = ({
  data = { object: createStripePriceFactory() },
  type = "price.updated",
  ...rest
} = {}) => ({ ...createStripeEventFactory(rest), data, type });

export const createStripeProductCreatedEventFactory: Factory<
  Stripe.ProductCreatedEvent
> = ({
  data = { object: createStripeProductFactory() },
  type = "product.created",
  ...rest
} = {}) => ({ ...createStripeEventFactory(rest), data, type });

export const createStripeProductDeletedEventFactory: Factory<
  Stripe.ProductDeletedEvent
> = ({
  data = { object: createStripeProductFactory() },
  type = "product.deleted",
  ...rest
} = {}) => ({ ...createStripeEventFactory(rest), data, type });

export const createStripeProductUpdatedEventFactory: Factory<
  Stripe.ProductUpdatedEvent
> = ({
  data = { object: createStripeProductFactory() },
  type = "product.updated",
  ...rest
} = {}) => ({ ...createStripeEventFactory(rest), data, type });

export const createStripeSubscriptionScheduleExpiringEventFactory: Factory<
  Stripe.SubscriptionScheduleExpiringEvent
> = ({
  data = { object: createStripeSubscriptionScheduleFactory() },
  type = "subscription_schedule.expiring",
  ...rest
} = {}) => ({ ...createStripeEventFactory(rest), data, type });

export const createStripeSubscriptionScheduleUpdatedEventFactory: Factory<
  Stripe.SubscriptionScheduleUpdatedEvent
> = ({
  data = { object: createStripeSubscriptionScheduleFactory() },
  type = "subscription_schedule.updated",
  ...rest
} = {}) => ({ ...createStripeEventFactory(rest), data, type });

/**
 * A webhook endpoint renders events at the API version it was created with,
 * not at the version this app sends requests with. Endpoints created for
 * stripe 23.0 use `2026-09-30.endive`. Its objects lack what later Endive
 * releases added: a subscription schedule's `pause_schedules`, a product
 * marketing feature's `loss_message`, and a checkout session's
 * `automatic_tax.address_collection_precision`.
 */
export const FIRST_ENDIVE_API_VERSION = "2026-09-30.endive";

/**
 * Endpoints created before stripe 23 use `2026-08-26.dahlia`. Its objects are
 * the `2026-09-30.endive` objects without the fields that Endive added.
 */
export const PREVIOUS_STRIPE_API_VERSION = "2026-08-26.dahlia";

/**
 * Relabels an event and replaces its object with an object of that version.
 */
export const toApiVersionEvent =
  (apiVersion: string) =>
  <Event extends Stripe.Event, VersionedObject>(
    event: Event,
    object: VersionedObject,
  ) => ({
    ...event,
    api_version: apiVersion,
    data: { ...event.data, object },
  });

export const toFirstEndiveEvent = toApiVersionEvent(FIRST_ENDIVE_API_VERSION);

export const toPreviousApiEvent = toApiVersionEvent(
  PREVIOUS_STRIPE_API_VERSION,
);

export const toFirstEndiveCheckoutSession = ({
  automatic_tax: {
    address_collection_precision: _addressCollectionPrecision,
    ...automaticTax
  },
  ...session
}: Stripe.Checkout.Session) => ({ ...session, automatic_tax: automaticTax });

export const toFirstEndiveProduct = ({
  marketing_features,
  ...product
}: Stripe.Product) => ({
  ...product,
  marketing_features: marketing_features.map(
    ({ loss_message: _lossMessage, ...feature }) => feature,
  ),
});

export const toFirstEndiveSubscriptionSchedule = ({
  pause_schedules: _pauseSchedules,
  ...schedule
}: Stripe.SubscriptionSchedule) => schedule;

export const toPreviousApiCheckoutSession = (
  session: Stripe.Checkout.Session,
) => {
  const {
    allowed_payment_method_types: _allowedPaymentMethodTypes,
    ...previous
  } = toFirstEndiveCheckoutSession(session);
  return previous;
};

export const toPreviousApiProduct = (product: Stripe.Product) => {
  const { tax_details: _taxDetails, ...previous } =
    toFirstEndiveProduct(product);
  return previous;
};

export const toPreviousApiSubscriptionSchedule =
  toFirstEndiveSubscriptionSchedule;

export const toPreviousApiSubscription = ({
  items,
  trial_settings,
  ...subscription
}: Stripe.Subscription) => ({
  ...subscription,
  items: {
    ...items,
    data: items.data.map(({ current_trial: _currentTrial, ...item }) => item),
  },
  trial_settings: trial_settings && {
    end_behavior: {
      missing_payment_method:
        trial_settings.end_behavior.missing_payment_method,
    },
  },
});
