import { useState, type ReactNode } from "react";
import {
  ArrowLeft, Check, ChevronDown, ChevronRight, Circle, CircleUserRound,
  MessageCircle, MoreHorizontal, Play, Plus, Send, SlidersHorizontal,
  Sparkles, X,
} from "lucide-react";

type ReviewState = "На проверке" | "Одобрено" | "Нужны правки";
type Panel = "review" | "activity";

const shots = [
  { id: "01", name: "Первый свет", time: "00:00 — 00:04", state: "Одобрено" as ReviewState, tone: "linear-gradient(135deg,#d8d0c4 0%,#aec0b8 47%,#344950 100%)", comment: "Свет очень точно держит настроение." },
  { id: "02", name: "Рука находит форму", time: "00:04 — 00:08", state: "На проверке" as ReviewState, tone: "linear-gradient(135deg,#ead6ca 0%,#b6cac1 48%,#5c7679 100%)", comment: "Можно чуть медленнее в момент касания?" },
  { id: "03", name: "В орбите ладоней", time: "00:08 — 00:12", state: "Нужны правки" as ReviewState, tone: "linear-gradient(135deg,#344a53 0%,#8ba5a0 54%,#d8b6a6 100%)", comment: "Проверить край объекта на втором проходе." },
  { id: "04", name: "Послесвечение", time: "00:12 — 00:15", state: "На проверке" as ReviewState, tone: "linear-gradient(135deg,#c78b82 0%,#d9c7b9 53%,#566a6d 100%)", comment: "Финальный стоп-кадр ждёт решения." },
];

function Button({ children, onClick, className = "", ariaLabel }: { children: ReactNode; onClick?: () => void; className?: string; ariaLabel?: string }) {
  return <button aria-label={ariaLabel} onClick={onClick} className={`transition active:scale-[.98] ${className}`}>{children}</button>;
}

function Visual({ tone, className = "" }: { tone: string; className?: string }) {
  return <div className={`relative overflow-hidden ${className}`} style={{ background: tone }}>
    <div className="absolute -right-8 top-7 h-32 w-32 rounded-full border-[15px] border-[#f7eadc]/65" />
    <div className="absolute bottom-[-28px] left-[40%] h-36 w-20 -rotate-12 rounded-t-full bg-[#273c42]/65" />
    <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-[#24363b]/55 to-transparent" />
    <span className="absolute bottom-3 left-3 rounded-full bg-[#f8f4ec]/70 px-2 py-1 text-[8px] font-bold tracking-[.14em] text-[#34484c]">16 : 9</span>
  </div>;
}

export function PorcelainReviewDeskRu() {
  const [selected, setSelected] = useState(1);
  const [panel, setPanel] = useState<Panel>("review");
  const [approved, setApproved] = useState(false);
  const [comment, setComment] = useState("");
  const [toast, setToast] = useState("");
  const [showMenu, setShowMenu] = useState(false);
  const active = shots[selected];

  const notify = (text: string) => {
    setToast(text);
    window.setTimeout(() => setToast(""), 1800);
  };
  const submitComment = () => {
    if (!comment.trim()) return;
    setComment("");
    notify("Комментарий добавлен к кадру");
  };

  return <main className="relative mx-auto h-[844px] w-full max-w-[390px] overflow-hidden bg-[#f3f0e9] font-['DM_Sans'] text-[#26363a] shadow-2xl">
    <div className="h-full overflow-y-auto [scrollbar-width:none]">
      <header className="flex h-[68px] items-center justify-between px-5">
        <Button onClick={() => notify("Возврат к кампаниям")} className="grid h-9 w-9 place-items-center rounded-full border border-[#d9d5cc] bg-[#f8f6ef]"><ArrowLeft size={16}/></Button>
        <div className="text-center"><p className="text-[9px] font-bold tracking-[.19em] text-[#7f8b89]">LUMEN / REVIEW DESK</p><p className="mt-1 text-[10px] font-semibold text-[#bd4a42]">КАМПАНИЯ 01</p></div>
        <Button onClick={() => setShowMenu(v => !v)} className="grid h-9 w-9 place-items-center rounded-full border border-[#d9d5cc] bg-[#f8f6ef]"><MoreHorizontal size={17}/></Button>
      </header>

      <section className="px-5 pb-7">
        <div className="flex items-end justify-between">
          <div><p className="text-[10px] font-bold tracking-[.14em] text-[#bd4a42]">КЛИЕНТСКАЯ ПРОВЕРКА</p><h1 className="mt-1 font-['Playfair_Display'] text-[28px] leading-none text-[#26363a]">Долгая дорога<br/><i>домой.</i></h1></div>
          <div className="text-right"><p className="text-[9px] font-bold tracking-[.1em] text-[#87928f]">ГОТОВНОСТЬ</p><p className="mt-1 text-[19px] font-semibold text-[#26363a]">2 / 4</p></div>
        </div>

        <div className="mt-5 flex gap-2">
          <Button onClick={() => setPanel("review")} className={`rounded-full px-3.5 py-2 text-[10px] font-bold ${panel === "review" ? "bg-[#26363a] text-[#f8f4ec]" : "border border-[#d7d5cd] bg-[#f8f6ef] text-[#7b8886]"}`}>Кадры и решения</Button>
          <Button onClick={() => setPanel("activity")} className={`rounded-full px-3.5 py-2 text-[10px] font-bold ${panel === "activity" ? "bg-[#26363a] text-[#f8f4ec]" : "border border-[#d7d5cd] bg-[#f8f6ef] text-[#7b8886]"}`}>История <span className="ml-1 text-[#bd4a42]">6</span></Button>
        </div>

        {panel === "review" ? <div className="mt-5">
          <div className="relative">
            <Visual tone={active.tone} className="h-[224px] rounded-[23px]" />
            <Button onClick={() => notify("Воспроизведение кадра")} className="absolute bottom-3 right-3 grid h-10 w-10 place-items-center rounded-full bg-[#f8f4ec]/90 text-[#26363a] shadow-lg"><Play size={16} fill="currentColor"/></Button>
            <div className="absolute left-3 top-3 rounded-full bg-[#26363a]/80 px-2.5 py-1.5 text-[9px] font-bold text-[#f8f4ec]">КАДР {active.id} · {active.state.toUpperCase()}</div>
          </div>
          <div className="mt-4 flex items-start justify-between"><div><h2 className="font-['Playfair_Display'] text-[23px] leading-none">{active.name}</h2><p className="mt-2 text-[10px] text-[#899390]">{active.time} · Cinema 35 · вертикальный экспорт</p></div><Button onClick={() => notify("Параметры кадра открыты")} className="grid h-9 w-9 place-items-center rounded-full border border-[#d8d5cc] bg-[#f8f6ef] text-[#6b7a79]"><SlidersHorizontal size={15}/></Button></div>
          <div className="mt-4 rounded-[18px] border border-[#d8d5cc] bg-[#e7eee9] p-4"><div className="flex items-center gap-2"><MessageCircle size={14} className="text-[#bd4a42]"/><p className="text-[10px] font-bold tracking-[.1em] text-[#56706d]">ПОСЛЕДНИЙ КОММЕНТАРИЙ</p></div><p className="mt-2 text-[12px] leading-5 text-[#506365]">«{active.comment}»</p><p className="mt-2 text-[9px] font-bold text-[#899795]">ОЛЬГА · 12 МИН НАЗАД</p></div>
          <div className="mt-4 flex gap-2"><Button onClick={() => { setApproved(true); notify("Кадр одобрен"); }} className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-[11px] font-bold ${approved ? "bg-[#56766f] text-[#f8f4ec]" : "bg-[#c44740] text-[#fff8ef]"}`}><Check size={14}/> {approved ? "Одобрено" : "Одобрить кадр"}</Button><Button onClick={() => notify("Запрошены правки")} className="grid h-[42px] w-[46px] place-items-center rounded-xl border border-[#d2cec5] bg-[#f8f6ef] text-[#bd4a42]"><Circle size={14}/></Button></div>
          <div className="mt-6"><div className="flex items-center justify-between"><p className="text-[10px] font-bold tracking-[.14em] text-[#7f8b89]">ОЧЕРЕДЬ ПРОВЕРКИ</p><span className="text-[10px] text-[#9aa3a0]">свайп для выбора</span></div><div className="mt-3 flex gap-2.5 overflow-hidden">{shots.map((shot, i) => <Button key={shot.id} onClick={() => { setSelected(i); setApproved(shot.state === "Одобрено"); }} className={`w-[78px] shrink-0 text-left ${selected === i ? "" : "opacity-50"}`}><Visual tone={shot.tone} className={`h-[82px] rounded-[14px] ${selected === i ? "ring-2 ring-[#bd4a42] ring-offset-2 ring-offset-[#f3f0e9]" : ""}`}/><p className="mt-1.5 truncate text-[10px] font-bold"><span className="mr-1 text-[#bd4a42]">{shot.id}</span>{shot.name}</p><p className="mt-1 text-[9px] text-[#84908d]">{shot.state}</p></Button>)}</div></div>
          <div className="mt-6 flex gap-2"><input value={comment} onChange={e => setComment(e.target.value)} onKeyDown={e => e.key === "Enter" && submitComment()} placeholder="Добавить комментарий к кадру…" className="min-w-0 flex-1 rounded-xl border border-[#d7d4cb] bg-[#f8f6ef] px-3 py-3 text-[11px] outline-none placeholder:text-[#a0a7a2] focus:border-[#bd4a42]"/><Button onClick={submitComment} className="grid h-[42px] w-[44px] place-items-center rounded-xl bg-[#26363a] text-[#f8f4ec]"><Send size={14}/></Button></div>
        </div> : <div className="mt-5 space-y-3"><div className="rounded-[20px] border border-[#d8d5cc] bg-[#e7eee9] p-4"><p className="text-[10px] font-bold tracking-[.13em] text-[#56706d]">ЛЕНТА РЕШЕНИЙ</p><p className="mt-2 font-['Playfair_Display'] text-[24px] leading-tight">История, которая<br/><i>держит контекст.</i></p></div>{["Ольга одобрила «Первый свет»", "Мара запросила правки к «В орбите ладоней»", "Тео добавил референс к кампании", "Новая версия «Рука находит форму»"].map((item, i) => <div key={item} className="flex gap-3 rounded-[17px] border border-[#dedbd3] bg-[#f8f6ef] p-4"><span className={`mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full ${i === 0 ? "bg-[#56766f] text-[#f8f4ec]" : "bg-[#f0d9d2] text-[#bd4a42]"}`}>{i === 0 ? <Check size={13}/> : <CircleUserRound size={14}/>}</span><div><p className="text-[11px] font-semibold leading-4">{item}</p><p className="mt-1 text-[9px] text-[#909996]">{i + 2} ч назад · кадр {String((i % 4) + 1).padStart(2, "0")}</p></div><ChevronRight size={14} className="ml-auto mt-1 text-[#a5aca8]"/></div>)}</div>}
      </section>
    </div>
    <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between rounded-full border border-[#d5d1c8] bg-[#f8f6ef]/95 px-4 py-3 shadow-[0_14px_38px_rgba(38,54,58,.16)] backdrop-blur-xl"><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-xl bg-[#f0d9d2] text-[#bd4a42]"><CircleUserRound size={16}/></span><div><p className="text-[10px] font-bold">Мара Вейл</p><p className="text-[9px] text-[#899390]">владелец кампании</p></div></div><Button onClick={() => notify("Ссылка на проверку скопирована")} className="flex items-center gap-1.5 rounded-full bg-[#c44740] px-3 py-2 text-[10px] font-bold text-[#fff8ef]"><Plus size={13}/> Пригласить</Button></div>
    {showMenu && <div className="absolute right-4 top-[57px] z-20 w-44 rounded-2xl border border-[#d6d2c9] bg-[#f8f6ef] p-2 shadow-xl"><Button onClick={() => { setShowMenu(false); notify("Настройки открыты"); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-[11px] font-bold"><Sparkles size={14} className="text-[#bd4a42]"/> Настройки кампании</Button><Button onClick={() => setShowMenu(false)} className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-[11px] font-bold"><X size={14}/> Закрыть меню</Button></div>}
    {toast && <div className="absolute bottom-[86px] left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#26363a] px-4 py-2 text-[10px] font-bold text-[#f8f4ec] shadow-xl">{toast}</div>}
  </main>;
}

export default PorcelainReviewDeskRu;