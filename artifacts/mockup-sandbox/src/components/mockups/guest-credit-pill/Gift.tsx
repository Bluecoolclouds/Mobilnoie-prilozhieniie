import { Gift as GiftIcon, Image, Film, Music, Bell, type LucideIcon } from 'lucide-react';
import './_group.css';

export function Gift() {
  return (
    <main className="gcp-root">
      <div className="gcp-stage">
        <header className="gcp-header">
          <div className="gcp-header-button" aria-label="Meduha">M</div>
          <div className="gcp-header-name">Meduha</div>
          <div className="gcp-header-button" aria-label="Уведомления"><Bell size={16} strokeWidth={1.7} /></div>
        </header>
        <div className="gcp-page">
          <div className="gcp-hero">
            <div className="gcp-copy">
              <p className="gcp-eyebrow">Гостевой режим</p>
              <h1 className="gcp-title">Создавайте<br />без лишнего.</h1>
              <p className="gcp-body">Обсуждайте идеи, храните референсы и готовьте проекты в одном месте.</p>
            </div>
            <div className="gcp-credit-card gcp-gift-card" aria-label="+8 кредитов за регистрацию">
              <span className="gcp-gift-icon"><GiftIcon size={15} strokeWidth={1.8} /></span>
              <span className="gcp-gift-copy"><strong className="gcp-gift-lead">+8 кредитов</strong><span className="gcp-gift-condition">за регистрацию</span></span>
            </div>
          </div>
          <section className="gcp-section" aria-label="В студии">
            <h2 className="gcp-section-heading">В студии</h2>
            <p className="gcp-section-caption">Подготовьте запуск.</p>
            <div className="gcp-grid">
              {([['Фото', Image], ['Видео', Film], ['Музыка', Music]] as [string, LucideIcon][]).map(([name, ToolIcon]) => <div className="gcp-tool-card" key={name}><span className="gcp-tool-icon"><ToolIcon size={18} strokeWidth={1.8} /></span><div><div className="gcp-tool-name">{name}</div><div className="gcp-tool-meta">Идея или референс</div></div></div>)}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}