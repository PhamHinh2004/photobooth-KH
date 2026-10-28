import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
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
              'Người dùng KH Booth'

            if (isMounted) {
              setFeaturedPost({
                id: first.id,
                caption: first.caption || 'Khoảnh khắc rực rỡ tại KH Booth',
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
            <span>Hệ Thống Trực Tuyến Thế Hệ Mới</span>
          </div>

          <h1 className="hero-main-title">
            Khám Phá Tính Năng <br />
            <span className="gradient-text">KH BOOTH</span> Studio & Social
          </h1>

          <p className="hero-subtitle">
            Nền tảng chụp ảnh photobooth kết hợp phong cách Y2K Cyber-Chic với công nghệ WebRTC & WebSocket 
            đồng bộ thời gian thực, trợ lý AI tư vấn tạo dáng, cùng mạng xã hội chia sẻ ảnh sinh động.
          </p>

          {/* REAL METRICS STATS BAR */}
          <div className="stats-metric-grid">
            <div className="stat-card">
              <span className="stat-number">{stats.framesCount}+</span>
              <span className="stat-label">Khung Ảnh Sẵn Có</span>
            </div>
            <div className="stat-card">
              <span className="stat-number">{stats.postsCount}+</span>
              <span className="stat-label">Tác Phẩm Chia Sẻ</span>
            </div>
            <div className="stat-card">
              <span className="stat-number">3 In 1</span>
              <span className="stat-label">Xuất Ảnh, GIF & Video</span>
            </div>
            <div className="stat-card">
              <span className="stat-number">Real-Time</span>
              <span className="stat-label">Đồng Bộ Phòng Nhóm</span>
            </div>
          </div>
        </section>

        {/* SECTION HEADER FOR 3 SPOTLIGHTS */}
        <div className="section-pill-tag">
          <span>CORE PLATFORM PILLARS</span>
          <h2>3 Tính Năng Đột Phá Định Hình Trải Nghiệm</h2>
        </div>

        {/* SPOTLIGHT 1: CHỤP ĐƠN & PHÒNG CHỤP NHÓM THỜI GIAN THỰC */}
        <section className="spotlight-section">
          <div className="spotlight-card spotlight-grid">
            <div className="spotlight-info">
              <span className="spotlight-badge badge-studio">
                <span className="material-symbols-outlined text-[16px]">photo_camera</span>
                STUDIO REVOLUTION
              </span>
              <h2 className="spotlight-title">
                Chụp Đơn & Phòng Chụp Nhóm <br />
                <span className="text-secondary">Thời Gian Thực</span>
              </h2>
              <p className="spotlight-desc">
                Phá vỡ giới hạn khoảng cách vật lý. Bạn có thể chụp đơn với chế độ tự động thông minh, hoặc mở 
                <strong> Phòng Chụp Nhóm Trực Tuyến</strong> kết nối qua LiveKit & WebSocket để bạn bè ở khắp mọi nơi cùng tạo dáng chung trên một khung hình.
              </p>

              <ul className="spotlight-features-list">
                <li>
                  <span className="feature-check material-symbols-outlined">check_circle</span>
                  <div>
                    <strong>Phòng Chờ LiveKit & WebSocket Tức Thì:</strong>
                    <p>Mời bạn bè bằng mã PIN 6 ký tự hoặc QR Code, sảnh chờ thấy webcam nhau trước khi bắt đầu.</p>
                  </div>
                </li>
                <li>
                  <span className="feature-check material-symbols-outlined">check_circle</span>
                  <div>
                    <strong>Đếm Ngược Đồng Bộ 3-2-1 & Multi-Cam:</strong>
                    <p>Toàn bộ thành viên chụp cùng lúc theo từng slot, có 2 giây nghỉ đổi tư thế linh hoạt.</p>
                  </div>
                </li>
                <li>
                  <span className="feature-check material-symbols-outlined">check_circle</span>
                  <div>
                    <strong>Xuất Đa Định Dạng Tự Động:</strong>
                    <p>Lưu trọn bộ Ảnh ghép chất lượng cao, Video tua nhanh quá trình chụp và file GIF sống động.</p>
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
                  Trải Nghiệm Chụp Đơn
                </Button>
                <Button
                  size="large"
                  className="btn-feature-secondary"
                  onClick={() => navigate('/group/new')}
                >
                  Tạo Phòng Nhóm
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
                    <span className="mockup-title-text">Chế độ chụp đơn</span>
                  </div>
                  <div className="solo-viewfinder">
                    <div className="viewfinder-lens">
                      <div className="crosshair"></div>
                      <div className="countdown-pill">Đang đếm ngược: 3s</div>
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
                      <span className="live-dot"></span> LIVE ROOM: <strong>VS19FR</strong>
                    </span>
                    <span className="member-count">2 Thành viên</span>
                  </div>
                  <div className="group-canvas-preview">
                    <div className="group-member-tile">
                      <div className="member-video-mock host-video">
                        <span className="material-symbols-outlined text-white/80 text-4xl">face</span>
                        <span className="member-tag">Chủ phòng</span>
                      </div>
                    </div>
                    <div className="group-member-tile">
                      <div className="member-video-mock peer-video">
                        <span className="material-symbols-outlined text-white/80 text-4xl">sentiment_satisfied</span>
                        <span className="member-tag">Bạn bè</span>
                      </div>
                    </div>
                  </div>
                  <div className="group-bottom-bar">
                    <span className="status-label">Khung: Deco 3 X 2</span>
                    <button className="mini-shoot-btn">Đang đồng bộ...</button>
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
                          <div className="post-timestamp">Vừa đăng tải • Đã kiểm duyệt</div>
                        </div>
                      </div>
                      <Tag color="purple">Thịnh hành #1</Tag>
                    </div>

                    <div className="social-image-container">
                      <img
                        src={featuredPost.cover_image_url}
                        alt="Ảnh photobooth thực tế"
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
                        <span>{featuredPost.likes_count} lượt thích</span>
                      </div>
                      <div className="stat-item">
                        <span className="material-symbols-outlined text-[18px]">chat_bubble</span>
                        <span>{featuredPost.comments_count} bình luận</span>
                      </div>
                      <div className="stat-item">
                        <span className="material-symbols-outlined text-[18px]">visibility</span>
                        <span>{featuredPost.views_count} lượt xem</span>
                      </div>
                    </div>

                    {/* Mini Analytics Badge */}
                    <div className="post-analytics-preview">
                      <div className="analytics-icon">
                        <span className="material-symbols-outlined text-secondary">insights</span>
                      </div>
                      <div className="analytics-text">
                        <strong>Bảng Phân Tích Bài Viết (Post Analytics):</strong>
                        <span>Theo dõi lượt tương tác, số người lưu và dùng chung khung ảnh.</span>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="spotlight-info">
              <span className="spotlight-badge badge-social">
                <span className="material-symbols-outlined text-[16px]">hub</span>
                SOCIAL & CREATOR ECONOMY
              </span>
              <h2 className="spotlight-title">
                Cộng Đồng Social & <br />
                <span className="text-secondary">Đánh Giá Sáng Tạo</span>
              </h2>
              <p className="spotlight-desc">
                Biến mỗi tấm ảnh photobooth thành tác phẩm truyền cảm hứng. Người dùng thoải mái chia sẻ, nhận phản hồi chất lượng từ cộng đồng, và khám phá Top xu hướng photobooth hot nhất.
              </p>

              <ul className="spotlight-features-list">
                <li>
                  <span className="feature-check material-symbols-outlined text-pink-500">check_circle</span>
                  <div>
                    <strong>Bảng Xếp Hạng & Top Xu Hướng:</strong>
                    <p>Khám phá các thiết kế photobooth đạt điểm đánh giá cao và được yêu thích nhất toàn trang.</p>
                  </div>
                </li>
                <li>
                  <span className="feature-check material-symbols-outlined text-pink-500">check_circle</span>
                  <div>
                    <strong>Chia Sẻ & Tái Sử Dụng Khung (Reuse Frame):</strong>
                    <p>Thích bố cục của bạn bè? Chỉ với 1 click bạn có thể áp dụng ngay khung ảnh đó để chụp tác phẩm riêng.</p>
                  </div>
                </li>
                <li>
                  <span className="feature-check material-symbols-outlined text-pink-500">check_circle</span>
                  <div>
                    <strong>Bảng Phân Tích Tương Tác Chi Tiết:</strong>
                    <p>Theo dõi thời gian thực số lượt thích, bình luận, chia sẻ và biểu đồ tiếp cận bài đăng của bạn.</p>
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
                  Khám Phá Cộng Đồng Feed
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
                AI COPILOT STUDIO
              </span>
              <h2 className="spotlight-title">
                Trợ Lý AI Chatbox & <br />
                <span className="text-secondary">Gợi Ý Khung Thông Minh</span>
              </h2>
              <p className="spotlight-desc">
                Bạn phân vân không biết chọn style nào hay tạo dáng ra sao? 
                <strong> KH AI Studio Assistant</strong> tích hợp trực tiếp hỗ trợ 24/7 để tư vấn phong cách, gợi ý góc chụp và phân tích số liệu xu hướng tức thì.
              </p>

              <ul className="spotlight-features-list">
                <li>
                  <span className="feature-check material-symbols-outlined text-cyan-500">check_circle</span>
                  <div>
                    <strong>Gợi Ý Tạo Dáng Theo Concept & Số Lượng Người:</strong>
                    <p>Bộ ý tưởng pose tự nhiên cho cặp đôi, nhóm bạn sinh nhật hay chụp đơn cá tính.</p>
                  </div>
                </li>
                <li>
                  <span className="feature-check material-symbols-outlined text-cyan-500">check_circle</span>
                  <div>
                    <strong>Phân Tích Dữ Liệu Khung Hot Nhất:</strong>
                    <p>Truy vấn và gợi ý ngay các mẫu khung đang thịnh hành (Deco 3x2, Sweet Moments 4-Cut, Y2K Retro,...).</p>
                  </div>
                </li>
                <li>
                  <span className="feature-check material-symbols-outlined text-cyan-500">check_circle</span>
                  <div>
                    <strong>Lưu Trữ & Quản Lý Nhiều Phiên Chat:</strong>
                    <p>Hỗ trợ tạo mới, đổi tên hoặc xem lại lịch sử các câu hỏi tư vấn mà không làm mất luồng trải nghiệm.</p>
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
                  Mở Trợ Lý AI Chatbox Ngay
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
                    <Tag color="cyan">Trực tuyến</Tag>
                  </div>
                  <span className="text-xs text-slate-400">Hỗ trợ phiên chụp</span>
                </div>

                <div className="ai-chat-body">
                  <div className="chat-bubble user-bubble">
                    Cho mình hỏi nhóm 2 người chụp kỷ niệm nên chọn khung nào và dáng pose gì dễ thương?
                  </div>

                  <div className="chat-bubble ai-bubble">
                    <div className="ai-bubble-badge">
                      <span className="material-symbols-outlined text-[16px]">magic_button</span> AI Gợi Ý
                    </div>
                    <p>Chào bạn! Đối với nhóm 2 người, hệ thống gợi ý cho bạn:</p>
                    <ul className="ai-suggestion-list">
                      <li><strong>Khung phù hợp:</strong> Deco 3 X 2 hoặc Sweet Moments 4-Cut với tone màu pastel dịu nhẹ.</li>
                      <li><strong>Kiểu pose 1:</strong> Tạo dáng nửa trái tim ghép đôi hoặc tựa lưng nhìn thẳng vào ống kính.</li>
                      <li><strong>Kiểu pose 2:</strong> Người trước nghiêng đầu cười tươi, người sau giơ biểu tượng chữ V.</li>
                    </ul>
                    <div className="ai-action-buttons">
                      <button className="ai-chip">Áp dụng khung gợi ý</button>
                      <button className="ai-chip secondary">Xem thêm dáng khác</button>
                    </div>
                  </div>
                </div>

                <div className="ai-chat-footer">
                  <div className="mock-input">Hỏi trợ lý AI về phong cách chụp, tạo dáng...</div>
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
            <span>HỆ SINH THÁI TOÀN DIỆN</span>
            <h2>Mọi Công Cụ Bạn Cần Để Tỏa Sáng</h2>
            <p className="text-slate-500 max-w-2xl mx-auto text-sm mt-1">
              Được xây dựng chỉn chu từ trải nghiệm người dùng đến hệ thống bảo mật cấp doanh nghiệp.
            </p>
          </div>

          <div className="tools-grid-4">
            <div className="tool-card">
              <div className="tool-icon bg-pink-100 text-pink-600">
                <span className="material-symbols-outlined">dashboard_customize</span>
              </div>
              <h3>Studio Frame Editor</h3>
              <p>Tự do tùy biến mẫu khung theo gu riêng: thay đổi màu sắc, nhãn dán, độ bo viền và sắp xếp vị trí slot hình linh hoạt.</p>
            </div>

            <div className="tool-card">
              <div className="tool-icon bg-sky-100 text-sky-600">
                <span className="material-symbols-outlined">photo_library</span>
              </div>
              <h3>Đa Dạng Định Dạng Output</h3>
              <p>Tải về file ảnh chất lượng cao 300DPI sắc nét, kèm video tua nhanh quá trình hậu trường và file GIF nhấp nháy bắt mắt.</p>
            </div>

            <div className="tool-card">
              <div className="tool-icon bg-purple-100 text-purple-600">
                <span className="material-symbols-outlined">collections_bookmark</span>
              </div>
              <h3>Bộ Sưu Tập Cá Nhân</h3>
              <p>Lưu trữ an toàn các bức ảnh kỷ niệm yêu thích, tạo danh mục riêng biệt và xem lại mọi lúc trên nền tảng đám mây.</p>
            </div>

            <div className="tool-card">
              <div className="tool-icon bg-emerald-100 text-emerald-600">
                <span className="material-symbols-outlined">verified_user</span>
              </div>
              <h3>Bảo Mật & Phân Quyền</h3>
              <p>Đăng nhập Google an toàn, xác thực tài khoản chặt chẽ, cùng hệ thống kiểm duyệt và quản lý chuyên nghiệp.</p>
            </div>
          </div>
        </section>

        {/* BOTTOM CALL TO ACTION */}
        <section className="bottom-cta-banner">
          <div className="cta-content">
            <h2>Sẵn Sàng Trải Nghiệm Studio Photobooth?</h2>
            <p>Bắt đầu ngay hôm nay để lưu giữ những kỷ niệm tuyệt vời cùng người thân và bạn bè.</p>
            <div className="cta-btn-group">
              <Button
                type="primary"
                size="large"
                className="btn-start-large"
                onClick={() => navigate('/capture')}
              >
                Chụp Ảnh Ngay
              </Button>
              <Button
                size="large"
                className="btn-guide-large"
                onClick={() => navigate('/guide')}
              >
                Xem Hướng Dẫn Chi Tiết
              </Button>
            </div>
          </div>
        </section>
      </div>
    </PublicLayout>
  )
}
