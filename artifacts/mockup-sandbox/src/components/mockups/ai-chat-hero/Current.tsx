import { Bell, Paperclip, Send, Zap } from "lucide-react";
import "./_group.css";

export function Current() {
  return (
    <div className="aiHero current">
      <div className="aiHeroFrame">
        <header className="aiHeroHeader">
          <div className="aiHeroBrand"><div className="aiHeroMark">m</div><span>Meduha</span></div>
          <span className="aiHeroHeaderTitle">AI чат</span>
          <div className="aiHeroHeaderAction"><Bell size={15} /></div>
        </header>
        <main className="aiHeroMain">
          <div className="aiHeroContextLabel">Новая сессия</div>
          <section className="aiHeroWelcome" style={{ marginTop: 14 }}>
            <div className="aiHeroIcon"><Zap size={18} strokeWidth={2.2} /></div>
            <h1 className="aiHeroHeading">Начнём с замысла</h1>
            <p className="aiHeroCopy">Опишите сцену или прикрепите референс. Я помогу сформулировать идею и подготовить её к будущему запуску.</p>
          </section>
          <div className="aiHeroGhost">Ваши идеи появятся здесь</div>
        </main>
        <div className="aiHeroComposer"><Paperclip size={16} /><span style={{ marginLeft: 10 }}>Опишите вашу идею</span><div className="aiHeroComposerButton"><Send size={16} /></div></div>
      </div>
    </div>
  );
}