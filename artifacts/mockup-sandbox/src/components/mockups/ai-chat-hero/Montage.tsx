import { Bell, Paperclip, Send } from "lucide-react";
import "./_group.css";

const images = ["sdxl.avif", "chroma.avif", "neta-lumina.avif", "perfect-pony-xl.avif"];
const imageUrl = (name: string) => `/__mockup/images/ai-chat-hero/${name}`;

export function Montage() {
  return (
    <div className="aiHero montage">
      <div className="aiHeroFrame">
        <header className="aiHeroHeader">
          <div className="aiHeroBrand"><div className="aiHeroMark">m</div><span>Meduha</span></div>
          <span className="aiHeroHeaderTitle">AI чат</span>
          <div className="aiHeroHeaderAction"><Bell size={15} /></div>
        </header>
        <main className="aiHeroMain">
          <div className="aiHeroContextLabel">Новая сессия · 01</div>
          <section className="montageWelcome">
            <div className="montageArt">{images.map((image) => <div className="montageTile" key={image}><img src={imageUrl(image)} alt="" /></div>)}</div>
            <h1 className="aiHeroHeading">Начнём с замысла</h1>
            <div className="montageRule" />
            <p className="aiHeroCopy">Опишите сцену или прикрепите референс. Я помогу сформулировать идею и подготовить её к будущему запуску.</p>
          </section>
        </main>
        <div className="aiHeroComposer"><Paperclip size={16} /><span style={{ marginLeft: 10 }}>Опишите вашу идею</span><div className="aiHeroComposerButton"><Send size={16} /></div></div>
      </div>
    </div>
  );
}