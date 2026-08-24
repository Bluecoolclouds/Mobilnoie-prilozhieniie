import { Bell, Paperclip, Send } from "lucide-react";
import "./_group.css";

const images = ["sdxl.avif", "chroma.avif", "neta-lumina.avif"];
const imageUrl = (name: string) => `/__mockup/images/ai-chat-hero/${name}`;

export function Editorial() {
  return (
    <div className="aiHero editorial">
      <div className="aiHeroFrame">
        <header className="aiHeroHeader">
          <div className="aiHeroBrand"><div className="aiHeroMark">m</div><span>Meduha</span></div>
          <span className="aiHeroHeaderTitle">AI чат</span>
          <div className="aiHeroHeaderAction"><Bell size={15} /></div>
        </header>
        <main className="aiHeroMain">
          <section className="editorialWelcome">
            <div className="editorialTopline"><span>Направление / 01</span><span>Готов к диалогу</span></div>
            <div className="editorialGallery">{images.map((image) => <div className="editorialImage" key={image}><img src={imageUrl(image)} alt="" /></div>)}</div>
            <div className="editorialCopy">
              <h1 className="aiHeroHeading">Начнём с замысла</h1>
              <p className="aiHeroCopy">Опишите сцену или прикрепите референс. Я помогу сформулировать идею и подготовить её к будущему запуску.</p>
            </div>
            <div className="editorialNote"><span className="editorialDot" />Можно начать с одного образа</div>
          </section>
        </main>
        <div className="aiHeroComposer"><Paperclip size={16} /><span style={{ marginLeft: 10 }}>Опишите вашу идею</span><div className="aiHeroComposerButton"><Send size={16} /></div></div>
      </div>
    </div>
  );
}