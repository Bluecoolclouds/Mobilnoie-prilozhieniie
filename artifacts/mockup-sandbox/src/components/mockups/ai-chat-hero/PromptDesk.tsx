import { ArrowUpRight, ImagePlus, Mic, Sparkles, WandSparkles, X } from "lucide-react";
import { useState } from "react";
import "./PromptDesk.css";

const imageUrl = (name: string) => `/__mockup/images/ai-chat-hero/${name}`;

const choices = [
  { title: "Сформулировать", detail: "из идеи в промпт", icon: Sparkles },
  { title: "Найти стиль", detail: "референсы и тон", icon: WandSparkles },
  { title: "Разобрать сцену", detail: "свет, кадр, детали", icon: ImagePlus },
  { title: "Свободный диалог", detail: "начать с нуля", icon: ArrowUpRight },
];

export function PromptDesk() {
  const [selected, setSelected] = useState(0);
  const [prompt, setPrompt] = useState("");
  const [reference, setReference] = useState(true);

  return (
    <div className="promptDesk">
      <div className="promptDeskFrame">
        <header className="promptDeskHeader">
          <div className="promptDeskBrand"><div className="promptDeskMark">m</div><span>Meduha</span></div>
          <div className="promptDeskHeaderMeta"><i className="promptDeskStatus" /> сессия 01</div>
        </header>
        <main className="promptDeskMain">
          <div className="promptDeskEyebrow">Лаборатория идей / 01</div>
          <h1 className="promptDeskTitle">Что сегодня<br /><em>собираем?</em></h1>
          <p className="promptDeskIntro">Выберите направление — я подхвачу контекст и помогу довести замысел до точного задания.</p>
          <div className="promptDeskLabel">Точка старта</div>
          <div className="promptDeskChoices">
            {choices.map(({ title, detail, icon: Icon }, index) => (
              <button className={`promptDeskChoice ${selected === index ? "active" : ""}`} key={title} onClick={() => setSelected(index)} type="button">
                <span className="promptDeskChoiceIcon"><Icon size={15} /></span>
                <strong>{title}</strong><span>{detail}</span>
              </button>
            ))}
          </div>
          {reference && (
            <div className="promptDeskReference">
              <img className="promptDeskThumb" src={imageUrl("chroma.avif")} alt="" />
              <div className="promptDeskReferenceText"><strong>Референс прикреплён</strong><span>chroma.avif · 2.4 MB</span></div>
              <button className="promptDeskClear" type="button" aria-label="Удалить референс" onClick={() => setReference(false)}><X size={15} /></button>
            </div>
          )}
        </main>
        <form className="promptDeskComposer" onSubmit={(event) => { event.preventDefault(); setPrompt(""); }}>
          <textarea className="promptDeskTextarea" value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="Расскажите, что хотите создать…" aria-label="Ваше сообщение" />
          <div className="promptDeskComposerBottom">
            <div className="promptDeskTools">
              <button className="promptDeskTool" type="button" aria-label="Прикрепить изображение" onClick={() => setReference(true)}><ImagePlus size={14} /></button>
              <button className="promptDeskTool" type="button" aria-label="Записать голос" onClick={() => setPrompt("Опишите идею голосом…")}><Mic size={14} /></button>
              <span className="promptDeskHint">shift + enter — новая строка</span>
            </div>
            <button className="promptDeskSend" type="submit" aria-label="Отправить"><ArrowUpRight size={17} /></button>
          </div>
        </form>
      </div>
    </div>
  );
}