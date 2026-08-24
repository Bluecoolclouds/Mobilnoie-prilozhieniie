import './_group.css';
import { Bell, Film, Image, Music, type LucideIcon } from 'lucide-react';

function Header() {
  return (
    <header className="gcp-header">
      <div className="gcp-header-button" aria-label="Meduha">M</div>
      <div className="gcp-header-name">Meduha</div>
      <div className="gcp-header-button" aria-label="Уведомления"><Bell size={16} strokeWidth={1.7} /></div>
    </header>
  );
}

function StudioTools() {
  return (
    <section className="gcp-section" aria-label="В студии">
      <h2 className="gcp-section-heading">В студии</h2>
      <p className="gcp-section-caption">Подготовьте запуск.</p>
      <div className="gcp-grid">
        {([
          [Image, 'Фото', 'Идея или референс'],
          [Film, 'Видео', 'Движение в кадре'],
          [Music, 'Музыка', 'Трек и настроение'],
        ] as [LucideIcon, string, string][]).map(([ToolIcon, name, meta]) => (
          <div className="gcp-tool-card" key={name}>
            <span className="gcp-tool-icon"><ToolIcon size={18} strokeWidth={1.8} /></span>
            <div><div className="gcp-tool-name">{name}</div><div className="gcp-tool-meta">{meta}</div></div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Current() {
  return (
    <main className="gcp-root">
      <div className="gcp-stage">
        <Header />
        <div className="gcp-page">
          <div className="gcp-hero">
            <div className="gcp-copy">
              <p className="gcp-eyebrow">Гостевой режим</p>
              <h1 className="gcp-title">Создавайте<br />без лишнего.</h1>
              <p className="gcp-body">Обсуждайте идеи, храните референсы и готовьте проекты в одном месте.</p>
            </div>
            <div className="gcp-credit-card">
              <span className="gcp-current-copy">+8 кредитов<br />за регистрацию</span>
            </div>
          </div>
          <StudioTools />
        </div>
      </div>
    </main>
  );
}