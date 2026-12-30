import { createBrowserRouter, Navigate, type RouteObject } from 'react-router-dom'
import AuthLayout from '../layouts/AuthLayout'
import AdminLayout from '../layouts/AdminLayout'
import AdminGuard from '../layouts/AdminGuard'
import LoginPage from '../../features/auth/pages/LoginPage'
import RegisterPage from '../../features/auth/pages/RegisterPage'
import ForgotPasswordPage from '../../features/auth/pages/ForgetPasswordPage'
import OAuthCallbackPage from '../../features/auth/pages/OAuthCallbackPage'
import SetupProfilePage from '../../features/auth/pages/SetupProfilePage'
import HomePage from '../../pages/home/HomePage'
import FeaturesPage from '../../pages/features/FeaturesPage'
import AboutUsPage from '../../pages/about/AboutUsPage'
import GuidePage from '../../pages/guide/GuidePage'
import ProfilePage from '../../pages/profile/ProfilePage'
import ChangePasswordPage from '../../pages/profile/ChangePasswordPage'
import AccountsPage from '../../features/admin/pages/AccountsPage'
import AccountDetailPage from '../../features/admin/pages/AccountDetailPage'
import CustomersPage from '../../features/admin/pages/CustomersPage'
import CustomerDetailPage from '../../features/admin/pages/CustomerDetailPage'
import ReviewsPage from '../../features/admin/pages/ReviewsPage'
import TrendingPostsPage from '../../features/admin/pages/TrendingPostsPage'
import TrendingPostAnalyticsPage from '../../features/admin/pages/TrendingPostAnalyticsPage'
import ModerationQueuePage from '../../features/admin/pages/ModerationQueuePage'
import CreateFramePage from '../../features/frame-studio/pages/CreateFramePage'
import FramesManagementPage from '../../features/frame-studio/pages/frames/FramesManagementPage'
import FrameEditorPage from '../../features/frame-studio/editor/FrameEditorPage'
import FrameImportPage from '../../features/frame-studio/pages/frames/FrameImportPage'
import AdminChatPage from '../../features/assistant/pages/AdminChatPage'
import AdminBookingsPage from '../../features/admin/pages/AdminBookingsPage'
import BookingBoothPage from '../../features/admin/pages/BookingBoothPage'
import AdminAddonsPage from '../../features/admin/pages/AdminAddonsPage'
import AdminTransactionsPage from '../../features/admin/pages/AdminTransactionsPage'
import AdminMerchantPage from '../../features/admin/pages/AdminMerchantPage'
import AdminSubscriptionsPage from '../../features/admin/pages/AdminSubscriptionsPage'
import AdminDriveFoldersPage from '../../features/admin/pages/AdminDriveFoldersPage'
import AdminPage from '../../features/admin/pages/AdminPage'
import SubscriptionPlansPage from '../../features/subscription/pages/SubscriptionPlansPage'

import TypeStyleDetailPage from '../../features/frame-studio/pages/TypeStyleDetailPage'
import CapturePage from '../../features/capture-studio/pages/CapturePage'
import FeedPage from '../../features/social/pages/FeedPage'
import PostDetailPage from '../../features/social/pages/PostDetailPage'
import PostAnalyticsPage from '../../features/social/pages/PostAnalyticsPage'
import MyPostsPage from '../../features/social/pages/MyPostsPage'
import MySavedPostsPage from '../../features/social/pages/MySavedPostsPage'
import PublicLayout from '../layouts/PublicLayout'
import UserGuard from '../layouts/UserGuard'
import GroupSetupPage from '../../features/group-capture/pages/GroupSetupPage'
import GroupSizePage from '../../features/group-capture/pages/GroupSizePage'
import GroupFramePage from '../../features/group-capture/pages/GroupFramePage'
import GroupJoinPage from '../../features/group-capture/pages/GroupJoinPage'
import GroupLobbyPage from '../../features/group-capture/pages/GroupLobbyPage'
import GroupStudioPage from '../../features/group-capture/pages/GroupStudioPage'
import GroupSharedEditPage from '../../features/group-capture/pages/GroupSharedEditPage'
import GroupVoiceLayout from '../../features/group-capture/pages/GroupVoiceLayout'
import GroupResultPage from '../../features/group-capture/pages/GroupResultPage'
import GroupAlbumPage from '../../features/group-capture/pages/GroupAlbumPage'

// Booking Pages
import BookingPage from '../../features/booking/pages/BookingPage'
import PaymentResultPage from '../../features/booking/pages/PaymentResultPage'
import MyBookingsPage from '../../features/booking/pages/MyBookingsPage'

const routes: RouteObject[] = [
  // Auth routes (không cần đăng nhập)
  {
    element: <AuthLayout />,
    children: [
      {
        path: '/login',
        element: <LoginPage />,
      },
      {
        path: '/register',
        element: <RegisterPage />,
      },
      {
        path: '/forgot-password',
        element: <ForgotPasswordPage />,
      },
      {
        path: '/forgetpassword',
        element: <ForgotPasswordPage />,
      },
      {
        path: '/setup-profile',
        element: <SetupProfilePage />,
      },
    ],
  },
  {
    path: '/oauth-callback',
    element: <OAuthCallbackPage />,
  },

  // Standalone fullscreen Admin Booth route (không bọc AdminLayout sidebar)
  {
    path: '/admin/bookings/:id/booth',
    element: <AdminGuard />,
    children: [
      {
        index: true,
        element: <BookingBoothPage />,
      },
    ],
  },

  // Admin routes
  {
    path: '/admin',
    element: <AdminLayout />,
    children: [
      {
        index: true,
        element: <AdminPage />,
      },
      {
        path: 'frames',
        element: <FramesManagementPage />,
      },
      {
        path: 'create-frame',
        element: <CreateFramePage />,
      },
      {
        path: 'frame-editor',
        element: <FrameEditorPage />,
      },
      {
        path: 'frame-import',
        element: <FrameImportPage />,
      },
      {
        path: 'accounts',
        element: <AccountsPage />,
      },
      {
        path: 'accounts/:id',
        element: <AccountDetailPage />,
      },
      {
        path: 'customers',
        element: <CustomersPage />,
      },
      {
        path: 'customers/:id',
        element: <CustomerDetailPage />,
      },
      {
        path: 'reviews',
        element: <ReviewsPage />,
      },
      {
        path: 'trending',
        element: <TrendingPostsPage />,
      },
      {
        path: 'trending/:id',
        element: <TrendingPostAnalyticsPage />,
      },
      {
        path: 'moderation',
        element: <ModerationQueuePage />,
      },
      {
        path: 'chat',
        element: <AdminChatPage />,
      },
      {
        path: 'bookings',
        element: <AdminBookingsPage />,
      },
      {
        path: 'addons',
        element: <AdminAddonsPage />,
      },
      {
        path: 'transactions',
        element: <AdminTransactionsPage />,
      },
      {
        path: 'merchant',
        element: <AdminMerchantPage />,
      },
      {
        path: 'subscriptions',
        element: <AdminSubscriptionsPage />,
      },
      {
        path: 'drive-folders',
        element: <AdminDriveFoldersPage />,
      },
      {
        path: 'type-styles',
        element: <Navigate to="/admin/frames?tab=type-styles" replace />,
      },
      {
        path: 'type-styles/:id',
        element: <TypeStyleDetailPage />,
      },
    ],
  },

  // Public / User routes protected from admin
  {
    path: '/',
    element: <UserGuard />,
    children: [
      {
        index: true,
        element: <HomePage />,
      },
      {
        path: 'features',
        element: <FeaturesPage />,
      },
      {
        path: 'about-us',
        element: <AboutUsPage />,
      },
      {
        path: 'guide',
        element: <GuidePage />,
      },
      {
        path: 'profile',
        element: <ProfilePage />,
      },
      {
        path: 'change-password',
        element: <ChangePasswordPage />,
      },
      // Photobooth capture
      {
        path: 'capture',
        element: <PublicLayout><CapturePage /></PublicLayout>,
      },
      // Social / Reviews
      {
        path: 'reviews',
        element: <PublicLayout><FeedPage /></PublicLayout>,
      },
      {
        path: 'reviews/:id',
        element: <PublicLayout><PostDetailPage /></PublicLayout>,
      },
      {
        path: 'reviews/:id/analytics',
        element: <PublicLayout><PostAnalyticsPage /></PublicLayout>,
      },
      {
        path: 'my-posts',
        element: <PublicLayout><MyPostsPage /></PublicLayout>,
      },
      {
        path: 'me/saved',
        element: <PublicLayout><MySavedPostsPage /></PublicLayout>,
      },
      // Booking routes
      {
        path: 'booking',
        element: <PublicLayout><BookingPage /></PublicLayout>,
      },
      {
        path: 'pricing',
        element: <PublicLayout><SubscriptionPlansPage /></PublicLayout>,
      },
      {
        path: 'booking/payment-result',
        element: <PublicLayout><PaymentResultPage /></PublicLayout>,
      },
      {
        path: 'my-bookings',
        element: <PublicLayout><MyBookingsPage /></PublicLayout>,
      },
      // Group Capture
      {
        path: 'group/new',
        element: <PublicLayout><GroupSetupPage /></PublicLayout>,
      },
      {
        path: 'group/new/size',
        element: <PublicLayout><GroupSizePage /></PublicLayout>,
      },
      {
        path: 'group/new/frame',
        element: <PublicLayout><GroupFramePage /></PublicLayout>,
      },
      {
        path: 'group/join/:code',
        element: <PublicLayout><GroupJoinPage /></PublicLayout>,
      },
      {
        path: 'group/:code',
        element: <PublicLayout><GroupVoiceLayout /></PublicLayout>,
        children: [
          {
            path: 'lobby',
            element: <GroupLobbyPage />,
          },
          {
            path: 'studio',
            element: <GroupStudioPage />,
          },
          {
            path: 'shared-edit',
            element: <GroupSharedEditPage />,
          },
        ],
      },
      {
        path: 'group/:code/result',
        element: <PublicLayout><GroupResultPage /></PublicLayout>,
      },
      {
        path: 'group/:code/album',
        element: <PublicLayout><GroupAlbumPage /></PublicLayout>,
      }
    ]
  },

  // Fallback
  {
    path: '*',
    element: <Navigate to="/" replace />,
  },
]

const router = createBrowserRouter(routes)

export default router
