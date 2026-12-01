import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button, Card, Tag, Skeleton } from 'antd'
import axiosInstance from '@/api/axios'
import PublicLayout from '@/components/layouts/PublicLayout'
import './FeaturesPage.css'

interface RealStats {
  framesCount: number
  postsCount: number
}

interface SpotlightPost {
  id: string
  caption?: string
  cover_image_url: string
  likes_count: number
  comments_count: number
  views_count?: number
  shares_count?: number
  repost_count?: number
  rating: number
  authorName: string
}

export default function FeaturesPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [stats, setStats] = useState<RealStats>({ framesCount: 65, postsCount: 22 })
  const [featuredPost, setFeaturedPost] = useState<SpotlightPost | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let isMounted = true

    async function loadRealData() {
      try {
        const [framesRes, postsRes] = await Promise.allSettled([
          axiosInstance.get('/frames'),
          axiosInstance.get('/posts?page=1&limit=5'),
        ])

        let fCount = 65
        if (framesRes.status === 'fulfilled' && Array.isArray(framesRes.value.data)) {
          fCount = framesRes.value.data.length
        }

        let pCount = 22
        if (postsRes.status === 'fulfilled' && postsRes.value.data) {
          pCount = postsRes.value.data.total ?? postsRes.value.data.data?.length ?? 22
          const list = postsRes.value.data.data || []
          if (list.length > 0) {
            const first = list[0]
            const author =
              first.account?.customer?.fullName ||
              first.account?.customer?.full_name ||
              first.account?.username ||
              t('featuresFull.fallbackAuthor')

            if (isMounted) {
              setFeaturedPost({
                id: first.id,
                caption: first.caption || t('featuresFull.fallbackCaption'),
                cover_image_url:
                  first.cover_image_url ||
                  'https://pub-4eb303709ef24609a3b420990203812a.r2.dev/photos/group/c4d4763a-a1fc-4726-bd70-2edab47e8e0c.png',
                likes_count: first.likes_count ?? 22,
                comments_count: first.comments_count ?? 50,
                views_count: first.views_count ?? 63,
                shares_count: first.shares_count ?? 10,
                rating: first.rating ?? 5,
                authorName: author,
              })
            }
          }
        }

        if (isMounted) {
          setStats({ framesCount: fCount, postsCount: pCount })
        }
      } catch (err) {
        console.error('Lỗi khi tải dữ liệu thực tế:', err)
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    loadRealData()
    return () => {
      isMounted = false
    }
  }, [])

  return (
    <PublicLayout>
      <div className="features-page-wrapper">
        {/* HERO SECTION */}
        <section className="features-hero-section">
          <div className="hero-badge">
            <span className="material-symbols-outlined text-[18px]">auto_awesome</span>
            <span>{t('features.badge')}</span>
          </div>

          <h1 className="hero-main-title">
            {t('features.heroPrefix')} <br />
            <span className="gradient-text">KH BOOTH</span> Studio & Social
          </h1>

          <p className="hero-subtitle">
            {t('features.heroSubtitle')}
          </p>

          {/* REAL METRICS STATS BAR */}
          <div className="stats-metric-grid">
            <div className="stat-card">
              <span className="stat-number">{stats.framesCount}+</span>
              <span className="stat-label">{t('features.statFrames')}</span>
            </div>
            <div className="stat-card">
              <span className="stat-number">{stats.postsCount}+</span>
              <span className="stat-label">{t('features.statPosts')}</span>
            </div>
            <div className="stat-card">
              <span className="stat-number">3 In 1</span>
              <span className="stat-label">{t('features.statExport')}</span>
            </div>
            <div className="stat-card">
              <span className="stat-number">Real-Time</span>
              <span className="stat-label">{t('features.statRealtime')}</span>
            </div>
          </div>
        </section>

        {/* SECTION HEADER FOR 3 SPOTLIGHTS */}
        <div className="section-pill-tag">
          <span>{t('featuresFull.pillarsTag')}</span>
          <h2>{t('features.pillarsTitle')}</h2>
        </div>

        {/* SPOTLIGHT 1: CHỤP ĐƠN & PHÒNG CHỤP NHÓM THỜI GIAN THỰC */}
        <section className="spotlight-section">
          <div className="spotlight-card spotlight-grid">
            <div className="spotlight-info">
              <span className="spotlight-badge badge-studio">
                <span className="material-symbols-outlined text-[16px]">photo_camera</span>
                {t('featuresFull.spotlight1.badge')}
              </span>
              <h2 className="spotlight-title">
                {t('features.spotlight1Title1')} <br />
                <span className="text-secondary">{t('features.spotlight1Title2')}</span>
              </h2>
              <p className="spotlight-desc">
                {t('featuresFull.spotlight1.descPrefix')}
                <strong>{t('featuresFull.spotlight1.descStrong')}</strong>
                {t('featuresFull.spotlight1.descSuffix')}
              </p>

              <ul className="spotlight-features-list">
                <li>
                  <span className="feature-check material-symbols-outlined">check_circle</span>
                  <div>
                    <strong>{t('featuresFull.spotlight1.item1Title')}</strong>
                    <p>{t('featuresFull.spotlight1.item1Desc')}</p>
                  </div>
                </li>
                <li>
                  <span className="feature-check material-symbols-outlined">check_circle</span>
                  <div>
                    <strong>{t('featuresFull.spotlight1.item2Title')}</strong>
                    <p>{t('featuresFull.spotlight1.item2Desc')}</p>
                  </div>
                </li>
                <li>
                  <span className="feature-check material-symbols-outlined">check_circle</span>
                  <div>
                    <strong>{t('featuresFull.spotlight1.item3Title')}</strong>
                    <p>{t('featuresFull.spotlight1.item3Desc')}</p>
                  </div>
                </li>
              </ul>

              <div className="spotlight-actions">
                <Button
                  type="primary"
                  size="large"
                  className="btn-feature-primary"
                  onClick={() => navigate('/capture')}
                >
                  {t('featuresFull.spotlight1.soloBtn')}
                </Button>
                <Button
                  size="large"
                  className="btn-feature-secondary"
                  onClick={() => navigate('/group/new')}
                >
                  {t('featuresFull.spotlight1.groupBtn')}
                </Button>
              </div>
            </div>

            {/* LIVE UI MOCKUP RECONSTRUCTION */}
            <div className="spotlight-visual">
              <div className="interactive-capture-mockup">
                {/* Left Mini Phone: Solo Mode */}
                <div className="mockup-frame solo-mockup">
                  <div className="mockup-header">
                    <span className="dot red"></span>
                    <span className="dot yellow"></span>
                    <span className="dot green"></span>
                    <span className="mockup-title-text">{t('featuresFull.spotlight1.mockSoloTitle')}</span>
                  </div>
                  <div className="solo-viewfinder">
                    <div className="viewfinder-lens">
                      <div className="crosshair"></div>
                      <div className="countdown-pill">{t('featuresFull.spotlight1.mockCountdown')}</div>
                      <div className="mockup-person-avatar">
                        <span className="material-symbols-outlined text-[64px] text-white/90">person</span>
                      </div>
                      <div className="flash-indicator">
                        <span className="material-symbols-outlined text-yellow-300">flash_on</span> Auto Flash
                      </div>
                    </div>
                    <div className="mockup-slots-strip">
                      <div className="mock-slot active">#1</div>
                      <div className="mock-slot">#2</div>
                      <div className="mock-slot">#3</div>
                      <div className="mock-slot">#4</div>
                    </div>
                  </div>
                </div>

                {/* Right Mini Phone: Group Live Studio */}
                <div className="mockup-frame group-mockup">
                  <div className="mockup-header group-header">
                    <span className="group-live-tag">
                      <span className="live-dot"></span> {t('featuresFull.spotlight1.mockLiveRoom')} <strong>VS19FR</strong>
                    </span>
                    <span className="member-count">{t('featuresFull.spotlight1.mockMembers')}</span>
                  </div>
                  <div className="group-canvas-preview">
                    <div className="group-member-tile">
                      <div className="member-video-mock host-video">
                        <span className="material-symbols-outlined text-white/80 text-4xl">face</span>
                        <span className="member-tag">{t('featuresFull.spotlight1.mockHost')}</span>
                      </div>
                    </div>
                    <div className="group-member-tile">
                      <div className="member-video-mock peer-video">
                        <span className="material-symbols-outlined text-white/80 text-4xl">sentiment_satisfied</span>
                        <span className="member-tag">{t('featuresFull.spotlight1.mockFriend')}</span>
                      </div>
                    </div>
                  </div>
                  <div className="group-bottom-bar">
                    <span className="status-label">{t('featuresFull.spotlight1.mockFrameLabel')}</span>
                    <button className="mini-shoot-btn">{t('featuresFull.spotlight1.mockSyncing')}</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SPOTLIGHT 2: CỘNG ĐỒNG SOCIAL & ĐÁNH GIÁ SÁNG TẠO */}
        <section className="spotlight-section reverse-order">
          <div className="spotlight-card spotlight-grid">
            {/* Visual: Live Post Card From Database */}
            <div className="spotlight-visual">
              <div className="social-feed-mockup">
                {loading ? (
                  <Card className="social-real-card">
                    <Skeleton active avatar paragraph={{ rows: 4 }} />
                  </Card>
                ) : featuredPost ? (
                  <div className="social-real-card">
                    <div className="social-card-header">
                      <div className="user-info">
                        <div className="user-avatar-placeholder">
                          {featuredPost.authorName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="user-fullname">{featuredPost.authorName}</div>
                          <div className="post-timestamp">{t('featuresFull.spotlight2.postTimestamp')}</div>
                        </div>
                      </div>
                      <Tag color="purple">{t('featuresFull.spotlight2.trendingTag')}</Tag>
                    </div>

                    <div className="social-image-container">
                      <img
                        src={featuredPost.cover_image_url}
                        alt={t('featuresFull.spotlight2.postImgAlt')}
                        className="social-post-img"
                        onError={(e) => {
                          // Fallback nếu ảnh R2 cần load thay thế
                          ;(e.target as HTMLImageElement).src =
                            'https://pub-4eb303709ef24609a3b420990203812a.r2.dev/photos/group/7b93dc57-2021-4700-8e85-abd55ec7f048.png'
                        }}
                      />
                      <div className="stars-overlay">
                        {'★'.repeat(featuredPost.rating || 5)}
                      </div>
                    </div>

                    <div className="social-card-caption">
                      <p>{featuredPost.caption}</p>
                    </div>

                    <div className="social-stats-row">
                      <div className="stat-item active">
                        <span className="material-symbols-outlined text-[18px]">favorite</span>
                        <span>{t('featuresFull.spotlight2.likes', { count: featuredPost.likes_count })}</span>
                      </div>
                      <div className="stat-item">
                        <span className="material-symbols-outlined text-[18px]">chat_bubble</span>
                        <span>{t('featuresFull.spotlight2.comments', { count: featuredPost.comments_count })}</span>
                      </div>
                      <div className="stat-item">
                        <span className="material-symbols-outlined text-[18px]">visibility</span>
                        <span>{t('featuresFull.spotlight2.views', { count: featuredPost.views_count })}</span>
                      </div>
                    </div>

                    {/* Mini Analytics Badge */}
                    <div className="post-analytics-preview">
                      <div className="analytics-icon">
                        <span className="material-symbols-outlined text-secondary">insights</span>
                      </div>
                      <div className="analytics-text">
                        <strong>{t('featuresFull.spotlight2.analyticsTitle')}</strong>
                        <span>{t('featuresFull.spotlight2.analyticsDesc')}</span>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="spotlight-info">
              <span className="spotlight-badge badge-social">
                <span className="material-symbols-outlined text-[16px]">hub</span>
                {t('featuresFull.spotlight2.badge')}
              </span>
              <h2 className="spotlight-title">
                {t('featuresFull.spotlight2.title1')} <br />
                <span className="text-secondary">{t('featuresFull.spotlight2.title2')}</span>
              </h2>
              <p className="spotlight-desc">
                {t('featuresFull.spotlight2.desc')}
              </p>

              <ul className="spotlight-features-list">
                <li>
                  <span className="feature-check material-symbols-outlined text-pink-500">check_circle</span>
                  <div>
                    <strong>{t('featuresFull.spotlight2.item1Title')}</strong>
                    <p>{t('featuresFull.spotlight2.item1Desc')}</p>
                  </div>
                </li>
                <li>
                  <span className="feature-check material-symbols-outlined text-pink-500">check_circle</span>
                  <div>
                    <strong>{t('featuresFull.spotlight2.item2Title')}</strong>
                    <p>{t('featuresFull.spotlight2.item2Desc')}</p>
                  </div>
                </li>
                <li>
                  <span className="feature-check material-symbols-outlined text-pink-500">check_circle</span>
                  <div>
                    <strong>{t('featuresFull.spotlight2.item3Title')}</strong>
                    <p>{t('featuresFull.spotlight2.item3Desc')}</p>
                  </div>
                </li>
              </ul>

              <div className="spotlight-actions">
                <Button
                  type="primary"
                  size="large"
                  className="btn-feature-primary"
                  onClick={() => navigate('/reviews')}
                >
                  {t('featuresFull.spotlight2.ctaBtn')}
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* SPOTLIGHT 3: TRỢ LÝ AI CHATBOX & GỢI Ý KHUNG */}
        <section className="spotlight-section">
          <div className="spotlight-card spotlight-grid">
            <div className="spotlight-info">
              <span className="spotlight-badge badge-ai">
                <span className="material-symbols-outlined text-[16px]">smart_toy</span>
                {t('featuresFull.spotlight3.badge')}
              </span>
              <h2 className="spotlight-title">
                {t('featuresFull.spotlight3.title1')} <br />
                <span className="text-secondary">{t('featuresFull.spotlight3.title2')}</span>
              </h2>
              <p className="spotlight-desc">
                {t('featuresFull.spotlight3.descPrefix')}
                <strong>{t('featuresFull.spotlight3.descStrong')}</strong>
                {t('featuresFull.spotlight3.descSuffix')}
              </p>

              <ul className="spotlight-features-list">
                <li>
                  <span className="feature-check material-symbols-outlined text-cyan-500">check_circle</span>
                  <div>
                    <strong>{t('featuresFull.spotlight3.item1Title')}</strong>
                    <p>{t('featuresFull.spotlight3.item1Desc')}</p>
                  </div>
                </li>
                <li>
                  <span className="feature-check material-symbols-outlined text-cyan-500">check_circle</span>
                  <div>
                    <strong>{t('featuresFull.spotlight3.item2Title')}</strong>
                    <p>{t('featuresFull.spotlight3.item2Desc')}</p>
                  </div>
                </li>
                <li>
                  <span className="feature-check material-symbols-outlined text-cyan-500">check_circle</span>
                  <div>
                    <strong>{t('featuresFull.spotlight3.item3Title')}</strong>
                    <p>{t('featuresFull.spotlight3.item3Desc')}</p>
                  </div>
                </li>
              </ul>

              <div className="spotlight-actions">
                <Button
                  type="primary"
                  size="large"
                  className="btn-feature-primary"
                  onClick={() => {
                    const aiBtn = document.querySelector('.ai-assistant-toggle-btn') as HTMLElement
                    if (aiBtn) aiBtn.click()
                  }}
                >
                  {t('featuresFull.spotlight3.ctaBtn')}
                </Button>
              </div>
            </div>

            {/* Visual: Real AI Chat Window Representation */}
            <div className="spotlight-visual">
              <div className="ai-chat-window-mockup">
                <div className="ai-window-header">
                  <div className="ai-status">
                    <span className="ai-pulse-dot"></span>
                    <span className="font-bold">KH AI Studio Assistant</span>
                    <Tag color="cyan">{t('featuresFull.spotlight3.mockOnline')}</Tag>
                  </div>
                  <span className="text-xs text-slate-400">{t('featuresFull.spotlight3.mockSessionSupport')}</span>
                </div>

                <div className="ai-chat-body">
                  <div className="chat-bubble user-bubble">
                    {t('featuresFull.spotlight3.mockUserMsg')}
                  </div>

                  <div className="chat-bubble ai-bubble">
                    <div className="ai-bubble-badge">
                      <span className="material-symbols-outlined text-[16px]">magic_button</span> {t('featuresFull.spotlight3.mockAiBadge')}
                    </div>
                    <p>{t('featuresFull.spotlight3.mockAiIntro')}</p>
                    <ul className="ai-suggestion-list">
                      <li><strong>{t('featuresFull.spotlight3.mockAiItem1Label')}</strong> {t('featuresFull.spotlight3.mockAiItem1Text')}</li>
                      <li><strong>{t('featuresFull.spotlight3.mockAiItem2Label')}</strong> {t('featuresFull.spotlight3.mockAiItem2Text')}</li>
                      <li><strong>{t('featuresFull.spotlight3.mockAiItem3Label')}</strong> {t('featuresFull.spotlight3.mockAiItem3Text')}</li>
                    </ul>
                    <div className="ai-action-buttons">
                      <button className="ai-chip">{t('featuresFull.spotlight3.mockChip1')}</button>
                      <button className="ai-chip secondary">{t('featuresFull.spotlight3.mockChip2')}</button>
                    </div>
                  </div>
                </div>

                <div className="ai-chat-footer">
                  <div className="mock-input">{t('featuresFull.spotlight3.mockInput')}</div>
                  <button className="mock-send-btn">
                    <span className="material-symbols-outlined text-[18px]">send</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* COMPREHENSIVE PLATFORM TOOLS - 4 COLUMNS */}
        <section className="comprehensive-tools-section">
          <div className="section-pill-tag">
            <span>{t('featuresFull.tools.tag')}</span>
            <h2>{t('featuresFull.tools.title')}</h2>
            <p className="text-slate-500 max-w-2xl mx-auto text-sm mt-1">
              {t('featuresFull.tools.desc')}
            </p>
          </div>

          <div className="tools-grid-4">
            <div className="tool-card">
              <div className="tool-icon bg-pink-100 text-pink-600">
                <span className="material-symbols-outlined">dashboard_customize</span>
              </div>
              <h3>{t('featuresFull.tools.card1Title')}</h3>
              <p>{t('featuresFull.tools.card1Desc')}</p>
            </div>

            <div className="tool-card">
              <div className="tool-icon bg-sky-100 text-sky-600">
                <span className="material-symbols-outlined">photo_library</span>
              </div>
              <h3>{t('featuresFull.tools.card2Title')}</h3>
              <p>{t('featuresFull.tools.card2Desc')}</p>
            </div>

            <div className="tool-card">
              <div className="tool-icon bg-purple-100 text-purple-600">
                <span className="material-symbols-outlined">collections_bookmark</span>
              </div>
              <h3>{t('featuresFull.tools.card3Title')}</h3>
              <p>{t('featuresFull.tools.card3Desc')}</p>
            </div>

            <div className="tool-card">
              <div className="tool-icon bg-emerald-100 text-emerald-600">
                <span className="material-symbols-outlined">verified_user</span>
              </div>
              <h3>{t('featuresFull.tools.card4Title')}</h3>
              <p>{t('featuresFull.tools.card4Desc')}</p>
            </div>
          </div>
        </section>

        {/* BOTTOM CALL TO ACTION */}
        <section className="bottom-cta-banner">
          <div className="cta-content">
            <h2>{t('featuresFull.cta.title')}</h2>
            <p>{t('featuresFull.cta.desc')}</p>
            <div className="cta-btn-group">
              <Button
                type="primary"
                size="large"
                className="btn-start-large"
                onClick={() => navigate('/capture')}
              >
                {t('featuresFull.cta.startBtn')}
              </Button>
              <Button
                size="large"
                className="btn-guide-large"
                onClick={() => navigate('/guide')}
              >
                {t('featuresFull.cta.guideBtn')}
              </Button>
            </div>
          </div>
        </section>
      </div>
    </PublicLayout>
  )
}
