import axiosInstance from '../../../shared/api/axios';
import type { BankTransferInfo } from '../../booking/api/booking.api';

export type SubscriptionTier = 'free' | 'plus' | 'pro';
export type SubscriptionStatus =
  | 'pending_payment'
  | 'active'
  | 'superseded'
  | 'expired'
  | 'cancelled';

export interface SubscriptionPlan {
  id: string;
  code: string;
  name: string;
  description: string | null;
  tier: 'plus' | 'pro';
  duration_days: number;
  price: number;
  booking_discount_pct: number;
  free_extra_frames: number;
  features: string[];
  is_active: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface UserSubscriptionRecord {
  id: string;
  account_id: string;
  plan_id: string;
  plan?: SubscriptionPlan;
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  cancelled_at: string | null;
  cancel_reason: string | null;
  expires_hold_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MySubscriptionOverview {
  current_tier: SubscriptionTier;
  active_subscription: UserSubscriptionRecord | null;
  remaining_days: number;
  benefits: {
    booking_discount_pct: number;
    free_extra_frames: number;
  };
  history: UserSubscriptionRecord[];
}

export interface SubscriptionQuoteResponse {
  mode: 'NEW' | 'EXTEND' | 'UPGRADE';
  plan: SubscriptionPlan;
  current_tier: SubscriptionTier;
  payment_provider?: 'sepay' | 'zalopay';
  base_price: number;
  prorated_credit: number;
  unused_days: number;
  payable_amount: number;
  estimated_period_start: string;
  estimated_period_end: string;
}

export interface CheckoutSubscriptionResponse {
  subscription: UserSubscriptionRecord;
  payment_id: string;
  payment_url: string;
  qr_code_url: string;
  qr_type?: 'image_url' | 'raw_text';
  payment_provider?: 'sepay' | 'zalopay';
  order_code?: string;
  bank_info?: BankTransferInfo;
  app_trans_id: string;
  expires_at: string;
  pricing: {
    mode: 'NEW' | 'EXTEND' | 'UPGRADE';
    base_price: number;
    prorated_credit: number;
    unused_days: number;
    payable_amount: number;
    estimated_period_end: string;
  };
  idempotent_replayed?: boolean;
}

export interface AdminSubscriptionAnalytics {
  active_counts: {
    plus: number;
    pro: number;
    total_active: number;
  };
  paid_orders: number;
  total_subscription_revenue: number;
  recent_subscribers: Array<
    UserSubscriptionRecord & {
      account?: {
        id: string;
        username?: string;
        email?: string;
      };
    }
  >;
}

export interface UpsertPlanPayload {
  code?: string;
  name: string;
  description?: string;
  tier: 'plus' | 'pro';
  duration_days: number;
  price: number;
  booking_discount_pct?: number;
  free_extra_frames?: number;
  features?: string[];
  is_active?: boolean;
  sort_order?: number;
}

export const subscriptionApi = {
  getPlans: async (): Promise<SubscriptionPlan[]> => {
    const { data } = await axiosInstance.get<SubscriptionPlan[]>('/subscriptions/plans');
    return data;
  },

  getMyOverview: async (): Promise<MySubscriptionOverview> => {
    const { data } = await axiosInstance.get<MySubscriptionOverview>('/subscriptions/me');
    return data;
  },

  previewCheckout: async (planId: string): Promise<SubscriptionQuoteResponse> => {
    const { data } = await axiosInstance.post<SubscriptionQuoteResponse>(
      '/subscriptions/preview-checkout',
      { plan_id: planId },
    );
    return data;
  },

  checkout: async (
    planId: string,
    idempotencyKey: string,
  ): Promise<CheckoutSubscriptionResponse> => {
    const { data } = await axiosInstance.post<CheckoutSubscriptionResponse>(
      '/subscriptions/checkout',
      { plan_id: planId },
      {
        headers: {
          'x-idempotency-key': idempotencyKey,
        },
      },
    );
    return data;
  },

  getOrderStatus: async (subscriptionId: string) => {
    const { data } = await axiosInstance.get(`/subscriptions/orders/${subscriptionId}`);
    return data as {
      subscription: UserSubscriptionRecord;
      payment: any;
      is_confirmed: boolean;
    };
  },

  simulateSuccess: async (subscriptionId: string) => {
    const { data } = await axiosInstance.post(
      `/subscriptions/${subscriptionId}/simulate-success`,
    );
    return data;
  },

  cancelAtPeriodEnd: async (reason?: string) => {
    const { data } = await axiosInstance.post<UserSubscriptionRecord>(
      '/subscriptions/cancel',
      { reason },
    );
    return data;
  },

  resumeSubscription: async () => {
    const { data } = await axiosInstance.post<UserSubscriptionRecord>(
      '/subscriptions/resume',
    );
    return data;
  },

  // Admin APIs
  getAdminAnalytics: async (): Promise<AdminSubscriptionAnalytics> => {
    const { data } = await axiosInstance.get<AdminSubscriptionAnalytics>(
      '/subscriptions/admin/analytics',
    );
    return data;
  },

  getAdminPlans: async (): Promise<SubscriptionPlan[]> => {
    const { data } = await axiosInstance.get<SubscriptionPlan[]>(
      '/subscriptions/admin/plans',
    );
    return data;
  },

  createPlan: async (payload: UpsertPlanPayload): Promise<SubscriptionPlan> => {
    const { data } = await axiosInstance.post<SubscriptionPlan>(
      '/subscriptions/admin/plans',
      payload,
    );
    return data;
  },

  updatePlan: async (
    planId: string,
    payload: Partial<UpsertPlanPayload>,
  ): Promise<SubscriptionPlan> => {
    const { data } = await axiosInstance.patch<SubscriptionPlan>(
      `/subscriptions/admin/plans/${planId}`,
      payload,
    );
    return data;
  },
};
