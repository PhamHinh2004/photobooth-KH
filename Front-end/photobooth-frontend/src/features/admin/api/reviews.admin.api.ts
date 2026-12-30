import axiosInstance from '../../../shared/api/axios';

export interface ReviewsMetrics {
  totalPosts: number;
  hiddenPosts: number;
  averageRating: number;
  totalInteractions: number;
}

export interface AdminTrendingPost {
  id: string;
  caption: string | null;
  cover_image_url: string;
  created_at: string;
  rating: number | null;
  likes_count: number;
  comments_count: number;
  views_count: number;
  saves_count: number;
  shares_count: number;
  use_frame_count: number;
  trending_score: number;
  trending_rank: number | null;
  account?: { username?: string };
  session?: { photo?: { frame?: { name?: string } } };
}

export interface AdminPostAnalytics {
  post: {
    id: string;
    caption: string | null;
    cover_image_url: string;
    created_at: string;
    status: string;
    rating: number | null;
    moderation_status: string;
    moderation_reason: string | null;
    frame_id: string | null;
    frame_name: string | null;
    author_name: string;
    author_username: string;
  };
  metrics: {
    likes_count: number;
    comments_count: number;
    views_count: number;
    saves_count: number;
    shares_count: number;
    use_frame_count: number;
    repost_count: number;
    total_engagements: number;
    engagements_per_100_views: number | null;
  };
  trending: {
    score: number;
    calculatedScore: number;
    rank: number | null;
    is_trending: boolean;
    rawScore: number;
    timeDecay: number;
    ageInDays: number;
    calculatedAt: string;
    percentile: number | null;
    totalPosts: number;
    rankingEligible: boolean;
  };
  scoreBreakdown: Array<{
    key: string;
    label: string;
    count: number;
    weight: number;
    points: number;
    sharePercent: number;
  }>;
  topPosts: Array<{
    id: string;
    rank: number;
    title: string;
    frame_name: string;
    author: string;
    likes: number;
    comments: number;
    views: number;
    score: number;
    isCurrent: boolean;
  }>;
}

export interface AdminPostEvidence {
  comments: {
    total: number;
    needsReview: number;
    hidden: number;
  };
  postReports: {
    open: number;
    resolved: number;
    items: Array<AdminContentReport & {
      status: 'open' | 'resolved';
      decision: 'approved' | 'rejected' | null;
    }>;
  };
  commentReports: {
    open: number;
    resolved: number;
    breakdown: Array<{
      reason: string;
      status: 'open' | 'resolved';
      count: number;
    }>;
  };
}

export interface AdminContentReport {
  id: string;
  reason: string;
  details: string | null;
  created_at: string;
  reporter?: { username?: string };
}

export interface AdminModerationPost {
  id: string;
  caption: string | null;
  cover_image_url: string;
  created_at: string;
  moderation_status: string;
  moderation_reason: string | null;
  account?: { username?: string };
}

export interface AdminModerationComment {
  id: string;
  post_id: string;
  content: string;
  created_at: string;
  moderation_status: string;
  moderation_reason: string | null;
  account?: { username?: string };
}

export interface AdminModerationQueue {
  posts: Array<{ post: AdminModerationPost; reports: AdminContentReport[] }>;
  comments: Array<{ comment: AdminModerationComment; reports: AdminContentReport[] }>;
  total: number;
}

export interface AdminPostComment extends AdminModerationComment {
  reports: AdminContentReport[];
}

export interface GetReviewsParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  rating?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export const reviewsAdminApi = {
  getMetrics: async (): Promise<ReviewsMetrics> => {
    const { data } = await axiosInstance.get('/admin/reviews/metrics');
    return data;
  },
  getTrendingPosts: async (page = 1, limit = 10) => {
    const { data } = await axiosInstance.get('/admin/reviews/trending', {
      params: { page, limit },
    });
    return data as {
      data: AdminTrendingPost[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    };
  },
  getPostAnalytics: async (id: string): Promise<AdminPostAnalytics> => {
    const { data } = await axiosInstance.get(`/admin/reviews/${id}/analytics`);
    return data;
  },
  getModerationQueue: async (): Promise<AdminModerationQueue> => {
    const { data } = await axiosInstance.get('/admin/moderation/queue');
    return data;
  },
  getPostCommentsForModeration: async (postId: string): Promise<AdminPostComment[]> => {
    const { data } = await axiosInstance.get(`/admin/moderation/posts/${postId}/comments`);
    return data;
  },
  getPostEvidence: async (postId: string): Promise<AdminPostEvidence> => {
    const { data } = await axiosInstance.get(`/admin/moderation/posts/${postId}/evidence`);
    return data;
  },
  reviewContent: async (
    targetType: 'post' | 'comment',
    targetId: string,
    decision: 'approved' | 'rejected',
    reason?: string,
  ) => {
    const { data } = await axiosInstance.patch(`/admin/moderation/${targetType}/${targetId}`, {
      decision,
      reason,
    });
    return data as { message: string };
  },
  getReviews: async (params: GetReviewsParams) => {
    const { data } = await axiosInstance.get('/admin/reviews', { params });
    return data;
  },
  exportCsv: async (params: GetReviewsParams): Promise<Blob> => {
    const { data } = await axiosInstance.get('/admin/reviews/export', {
      params,
      responseType: 'blob',
    });
    return data;
  },
  getReviewDetail: async (id: string) => {
    const { data } = await axiosInstance.get(`/admin/reviews/${id}`);
    return data;
  },
  updateStatus: async (id: string, status: string) => {
    const { data } = await axiosInstance.patch(`/admin/reviews/${id}/status`, { status });
    return data;
  },
  updatePin: async (id: string, is_pinned: boolean) => {
    const { data } = await axiosInstance.patch(`/admin/reviews/${id}/pin`, { is_pinned });
    return data;
  },
  deleteReview: async (id: string) => {
    const { data } = await axiosInstance.delete(`/admin/reviews/${id}`);
    return data;
  }
};
