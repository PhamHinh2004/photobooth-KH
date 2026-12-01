import React from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '@/stores/auth.store'
import PublicLayout from '@/components/layouts/PublicLayout'
import './AboutUsPage.css'

const teamMembers = [
  {
    nameKey: 'aboutExtra.member1Name',
    role: 'CO-FOUNDER & PRODUCT LEAD',
    descriptionKey: 'about.member1Desc',
    image: 'https://lh3.googleusercontent.com/aida-public/AB6AXuD165cJA01ImyuxpJMg-j3cKqinq7bmHm67Hs3QFE2DZMBmOurQUAZmfQ-OEqiFhd4Xu3PD5lK1EN9MMUh8uTdjUqUCJskXVCuXDxQloHmJ7DaQ4g9tgzvX-GfvP3YOuNk_Rd5o2Slj5_E2j62jDaStVDiIbJFmftZY2Ai5DUIplisq4R9ndnDVf3wEEU1ulHGakPJiuO5LcQgLIW6r3sVze93TMt7CgvgPt423LzHgzK9BILT1-t_eilnK5NadxWgKavY',
  },
  {
    nameKey: 'aboutExtra.member2Name',
    role: 'CO-FOUNDER & TECH LEAD',
    descriptionKey: 'about.member2Desc',
    image: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCAhmoIGnYHjgM3JjBOgX7N2paTnHFmIFqp5fPS2WwRNel2zkTLkxbv9yxQetCMhUIMwsjr4VBVGyUMRT8ddTMmoZY80BGqX7SCVMYce24SCgxQHvKZdYoM3ad0GpPITvrMw1ccR2G0IKzmrKpYP9jIh2UEkEMgIp4UW96t99IdWuLIVXbYsA_QR1JUkPX57TKSSbBPNOzZht4F6Sqa4ehcDB-wfrzR82pw7frIxva53rHOEHn-dLQEkB1fXURCqm5txFU',
  },
]

const AboutUsPage: React.FC = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { isAuthenticated } = useAuthStore()

  return (
    <PublicLayout>
      <div className="about-page">
        <div className="about-noise" aria-hidden="true" />
        <main>
        <section className="about-hero">
          <div><p className="about-kicker"><span /> ABOUT US / KH BOOTH</p><h1>{t('about.heroLine1')}<br /><em>{t('about.heroHighlight')}</em><br />{t('about.heroLine3')}</h1></div>
          <div className="about-intro"><p>{t('about.intro')}</p><span className="about-arrow">↓</span></div>
        </section>

        <section className="about-story"><div className="about-story-label"><span>01</span><span>OUR STORY</span></div><div className="about-story-copy"><h2>{t('about.storyLine1')}<br /><em>{t('about.storyHighlight')}</em></h2><p>{t('about.storyBody')}</p></div><div className="about-stamp">MADE WITH<br /><strong>✦</strong><br />CARE · 2026</div></section>

        <section className="about-proof"><div className="about-section-heading"><div><p className="about-kicker">02 / WHY KH BOOTH</p><h2>{t('about.whyLine1')}<br /><em>{t('about.whyHighlight')}</em></h2></div><p className="about-proof-intro">{t('about.whyIntro')}</p></div><div className="about-proof-grid"><article className="about-proof-item"><span>01</span><h3>{t('about.proof1Title')}</h3><p>{t('about.proof1Desc')}</p></article><article className="about-proof-item"><span>02</span><h3>{t('about.proof2Title')}</h3><p>{t('about.proof2Desc')}</p></article><article className="about-proof-item"><span>03</span><h3>{t('about.proof3Title')}</h3><p>{t('about.proof3Desc')}</p></article></div></section>

        <section className="about-team"><div className="about-section-heading"><div><p className="about-kicker">03 / THE PEOPLE</p><h2>{t('about.teamLine1')}<br /><em>{t('about.teamHighlight')}</em></h2></div><p className="about-proof-intro">{t('about.teamIntro')}</p></div><div className="about-team-grid">{teamMembers.map((member, index) => { const memberName = t(member.nameKey); return <article className="about-member" key={member.nameKey}><div className="about-member-photo"><img src={member.image} alt={t('aboutExtra.memberPhotoAlt', { name: memberName })} /><span>0{index + 1}</span></div><div className="about-member-info"><h3>{memberName}</h3><p className="about-role">{member.role}</p><p>{t(member.descriptionKey)}</p></div></article> })}</div></section>

        <section className="about-connect"><div><p className="about-kicker">04 / STAY CONNECTED</p><br/><h2>{t('about.connectLine1')}<br /><em>{t('about.connectHighlight')}</em></h2></div><div className="about-connect-copy"><p>{t('about.connectBody')}</p><div className="about-socials"><a href="https://www.facebook.com" target="_blank" rel="noreferrer">Facebook <span>↗</span></a><a href="https://www.instagram.com" target="_blank" rel="noreferrer">Instagram <span>↗</span></a><a href="mailto:hello@khbooth.vn">Email <span>↗</span></a></div></div></section>

        <section className="about-cta"><div><p className="about-kicker">YOUR NEXT MEMORY</p><h2>{t('about.ctaLine1')}<br /><em>{t('about.ctaHighlight')}</em></h2></div><button onClick={() => navigate(isAuthenticated ? '/capture' : '/login')} className="about-cta-button">{t('about.ctaBtn')} <span>↗</span></button></section>
        </main>
      </div>

    </PublicLayout>
  )
}

export default AboutUsPage