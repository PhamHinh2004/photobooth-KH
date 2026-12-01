import { createBrowserRouter, Navigate, type RouteObject } from 'react-router-dom'
import AuthLayout from '../components/layouts/AuthLayout'
import AdminLayout from '../components/layouts/AdminLayout'
import AdminGuard from '../components/layouts/AdminGuard'
import LoginPage from '../pages/auth/LoginPage'
import RegisterPage from '../pages/auth/RegisterPage'
import ForgotPasswordPage from '../pages/auth/ForgetPasswordPage'
import OAuthCallbackPage from '../pages/auth/OAuthCallbackPage'
import SetupProfilePage from '../pages/auth/SetupProfilePage'
import HomePage from '../pages/home/HomePage'
import FeaturesPage from '../pages/features/FeaturesPage'
import AboutUsPage from '../pages/about/AboutUsPage'
import GuidePage from '../pages/guide/GuidePage'
import ProfilePage from '../pages/profile/ProfilePage'
import ChangePasswordPage from '../pages/profile/ChangePasswordPage'
import AccountsPage from '../pages/admin/AccountsPage'
import AccountDetailPage from '../pages/admin/AccountDetailPage'
import CustomersPage from '../pages/admin/CustomersPage'
import CustomerDetailPage from '../pages/admin/CustomerDetailPage'
import ReviewsPage from '../pages/admin/ReviewsPage'
import TrendingPostsPage from '../pages/admin/TrendingPostsPage'
import TrendingPostAnalyticsPage from '../pages/admin/TrendingPostAnalyticsPage'
import ModerationQueuePage from '../pages/admin/ModerationQueuePage'
import CreateFramePage from '../pages/admin/CreateFramePage'
import FramesManagementPage from '../pages/admin/frames/FramesManagementPage'
import FrameEditorPage from '../pages/admin/frame-editor/FrameEditorPage'
import FrameImportPage from '../pages/admin/frames/FrameImportPage'
import AdminChatPage from '../pages/admin/AdminChatPage'
import AdminBookingsPage from '../pages/admin/AdminBookingsPage'
import BookingBoothPage from '../pages/admin/BookingBoothPage'
import AdminAddonsPage from '../pages/admin/AdminAddonsPage'
import AdminTransactionsPage from '../pages/admin/AdminTransactionsPage'
import AdminMerchantPage from '../pages/admin/AdminMerchantPage'
import AdminSubscriptionsPage from '../pages/admin/AdminSubscriptionsPage'
import AdminDriveFoldersPage from '../pages/admin/AdminDriveFoldersPage'
import AdminPage from '../pages/admin/AdminPage'
import SubscriptionPlansPage from '../pages/subscription/SubscriptionPlansPage'

import TypeStyleDetailPage from '../pages/admin/TypeStyleDetailPage'
import CapturePage from '../pages/capture/CapturePage'
import FeedPage from '../pages/social/FeedPage'
import PostDetailPage from '../pages/social/PostDetailPage'
import PostAnalyticsPage from '../pages/social/PostAnalyticsPage'
import MyPostsPage from '../pages/social/MyPostsPage'
import MySavedPostsPage from '../pages/social/MySavedPostsPage'
import PublicLayout from '../components/layouts/PublicLayout'
import UserGuard from '../components/layouts/UserGuard'
import GroupSetupPage from '../features/group-capture/pages/GroupSetupPage'
import GroupSizePage from '../features/group-capture/pages/GroupSizePage'
import GroupFramePage from '../features/group-capture/pages/GroupFramePage'
import GroupJoinPage from '../features/group-capture/pages/GroupJoinPage'
import GroupLobbyPage from '../features/group-capture/pages/GroupLobbyPage'
import GroupStudioPage from '../features/group-capture/pages/GroupStudioPage'
import GroupSharedEditPage from '../features/group-capture/pages/GroupSharedEditPage'
import GroupVoiceLayout from '../features/group-capture/pages/GroupVoiceLayout'
import GroupResultPage from '../features/group-capture/pages/GroupResultPage'
import GroupAlbumPage from '../features/group-capture/pages/GroupAlbumPage'

// Booking Pages
import BookingPage from '../pages/booking/BookingPage'
import PaymentResultPage from '../pages/booking/PaymentResultPage'
import MyBookingsPage from '../pages/booking/MyBookingsPage'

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
