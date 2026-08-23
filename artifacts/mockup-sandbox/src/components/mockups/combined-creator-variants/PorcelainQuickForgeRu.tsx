import { useState, type ReactNode } from "react";
import {
  ArrowLeft,
  AudioLines,
  Check,
  ChevronRight,
  CircleUserRound,
  Clock3,
  Film,
  ImagePlus,
  Layers3,
  Paperclip,
  Plus,
  Rss,
  Send,
  Sparkles,
  WandSparkles,
  X,
} from "lucide-react";

type Format = "Фото" | "Видео" | "Музыка";

const formatData: Record<Format, { label: string; detail: string; cost: string; icon: ReactNode; tint: string }> = {
  Фото: {
    label: "Фото",
    detail: "Кадр, продукт или образ",
    cost: "2 кредита",
    icon: <ImagePlus size={19} />,
    tint: "bg-[#f2ddd6] text-[#bd3d38]",
  },
  Видео: {
    label: "Видео",
    detail: "Движение из идеи или кадра",
    cost: "3 кредита",
    icon: <Film size={19} />,
    tint: "bg-[#dce8e3] text-[#456967]",
  },
  Музыка: {
    label: "Музыка",
    detail: "Ритм, голос и настроение",
    cost: "3 кредита",
    icon: <AudioLines size={19} />,
    tint: "bg-[#e8dfd0] text-[#946449]",
  },
};

function Action({
  children,
  onClick,
  className = "",
  ariaLabel,
}: {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onClick={onClick}
      className={`transition active:scale-[.98] ${className}`}
    >
      {children}
    </button>
  );
}

function Header({ title, onBack, onInfo }: { title: string; onBack?: () => void; onInfo?: () => void }) {
  return (
    <header className="flex h-16 items-center justify-between px-5">
      <Action
        onClick={onBack}
        className="grid h-9 w-9 place-items-center rounded-full border border-[#d9d5cc] bg-[#f8f6f0] text-[#263338]"
        ariaLabel={onBack ? "Назад" : "Porcelain"}
      >
        {onBack ? <ArrowLeft size={17} /> : <span className="text-[15px] font-semibold">P</span>}
      </Action>
      <span className="text-[12px] font-semibold tracking-[.01em] text-[#435157]">{title}</span>
      <Action
        onClick={onInfo}
        className="grid h-9 w-9 place-items-center rounded-full border border-[#d9d5cc] bg-[#f8f6f0] text-[#263338]"
        ariaLabel="Профиль"
      >
        {onInfo ? <CircleUserRound size={16} /> : <Sparkles size={16} />}
      </Action>
    </header>
  );
}

function BottomNav({ onCreate, onToast }: { onCreate: () => void; onToast: (text: string) => void }) {
  return (
    <nav className="absolute bottom-4 left-4 right-4 z-10 flex h-[64px] items-center justify-around rounded-full border border-[#d4d0c7] bg-[#f7f5ef]/95 px-1 shadow-[0_14px_38px_rgba(38,51,56,.16)] backdrop-blur-xl">
      <Action onClick={() => onToast("Лента обновлена")} className="flex w-[58px] flex-col items-center gap-1 text-[9px] font-semibold text-[#819096]">
        <Rss size={17} />
        <span>Лента</span>
      </Action>
      <Action onClick={() => onToast("История открыта")} className="flex w-[58px] flex-col items-center gap-1 text-[9px] font-semibold text-[#819096]">
        <Clock3 size={17} />
        <span>История</span>
      </Action>
      <Action
        onClick={onCreate}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#c7433d] text-[#fffaf3] shadow-[0_7px_18px_rgba(175,53,48,.28)]"
        ariaLabel="Быстрая генерация"
      >
        <Plus size={23} />
      </Action>
      <Action onClick={() => onToast("Ваши проекты открыты")} className="flex w-[58px] flex-col items-center gap-1 text-[9px] font-semibold text-[#819096]">
        <Layers3 size={17} />
        <span>Проекты</span>
      </Action>
      <Action onClick={() => onToast("Профиль открыт")} className="flex w-[58px] flex-col items-center gap-1 text-[9px] font-semibold text-[#819096]">
        <CircleUserRound size={17} />
        <span>Профиль</span>
      </Action>
    </nav>
  );
}

function ReferenceCard({ onClick, attached }: { onClick: () => void; attached: boolean }) {
  return (
    <Action
      onClick={onClick}
      className={`relative flex min-h-[134px] w-full items-center justify-center overflow-hidden rounded-[22px] border text-center ${
        attached ? "border-[#bd3d38] bg-[#e7eeea]" : "border-dashed border-[#c7cbc4] bg-[#f8f6f0]"
      }`}
    >
      {attached ? (
        <>
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_72%_20%,#d79b89_0_12%,transparent_13%),linear-gradient(145deg,#4e686b,#c6d1c7_58%,#d8a18c)]" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#263338]/45 to-transparent" />
          <div className="relative flex w-full items-end justify-between self-end p-3 text-left text-[#fffaf3]">
            <span><b className="block text-[12px]">lookbook-green.webp</b><small className="text-[10px] text-[#f2e9df]/80">Референс добавлен</small></span>
            <span className="grid h-7 w-7 place-items-center rounded-full bg-[#f8f6f0] text-[#bd3d38]"><Check size={14} /></span>
          </div>
        </>
      ) : (
        <div className="flex flex-col items-center">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#e8efea] text-[#56706f]"><Paperclip size={17} /></span>
          <b className="mt-3 text-[12px] text-[#526264]">Добавить референс</b>
          <small className="mt-1 text-[10px] text-[#8b9897]">Фото, кадр или мудборд</small>
        </div>
      )}
    </Action>
  );
}

export function PorcelainQuickForgeRu() {
  const [quickOpen, setQuickOpen] = useState(true);
  const [format, setFormat] = useState<Format>("Фото");
  const [prompt, setPrompt] = useState("Белые кроссовки на мокром сланце, утренний свет");
  const [attached, setAttached] = useState(false);
  const [notice, setNotice] = useState("");
  const [credits, setCredits] = useState(8);

  const toast = (text: string) => {
    setNotice(text);
    window.setTimeout(() => setNotice(""), 1800);
  };

  const generate = () => {
    const price = format === "Фото" ? 2 : 3;
    if (credits < price) {
      toast("Нужно больше кредитов");
      return;
    }
    setCredits((value) => value - price);
    toast(`${format} добавлено в историю`);
  };

  const home = (
    <>
      <Header title="Porcelain" onInfo={() => toast("Профиль открыт")} />
      <div className="px-5 pb-24">
        <div className="mt-5 flex items-start justify-between">
          <div>
            <p className="text-[11px] font-medium text-[#bd3d38]">Доброе утро, Мара</p>
            <h1 className="mt-2 text-[31px] font-semibold leading-[1.04] tracking-[-.04em] text-[#263338]">Создавайте<br />без лишнего.</h1>
            <p className="mt-2 max-w-[220px] text-[12px] leading-5 text-[#738082]">Одна идея — фото, видео или музыка.</p>
          </div>
          <div className="rounded-2xl border border-[#d9d8d1] bg-[#f8f6f0] px-3 py-2 text-right">
            <p className="text-[9px] text-[#8a9695]">Ваш баланс</p>
            <p className="mt-1 text-[20px] font-semibold text-[#263338]">{credits}<span className="ml-1 text-[10px] font-medium text-[#8a9695]">кр.</span></p>
          </div>
        </div>
        <Action onClick={() => setQuickOpen(true)} className="group mt-8 w-full rounded-[25px] bg-[#263338] p-5 text-left text-[#f8f6f0] shadow-[0_18px_30px_rgba(38,51,56,.16)]">
          <div className="flex items-start justify-between">
            <span className="rounded-full bg-[#c7433d] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[.12em] text-[#fffaf3]">В один шаг</span>
            <WandSparkles size={19} className="text-[#e9b3a6]" />
          </div>
          <h2 className="mt-12 text-[25px] font-semibold tracking-[-.04em]">Быстрая генерация</h2>
          <div className="mt-2 flex items-center justify-between text-[11px] text-[#afbeb8]"><span>Начните с идеи или референса</span><ChevronRight size={16} /></div>
        </Action>
        <div className="mt-7 flex items-center justify-between"><p className="text-[12px] font-semibold text-[#526264]">Недавнее</p><Action onClick={() => toast("История открыта")} className="text-[11px] font-semibold text-[#bd3d38]">Вся история</Action></div>
        <div className="mt-3 space-y-2">
          {["Послесвечение · Видео", "Тёплая пауза · Музыка"].map((item, index) => (
            <Action key={item} onClick={() => toast(`${item} открыто`)} className="flex w-full items-center gap-3 rounded-2xl border border-[#ddd9d0] bg-[#f8f6f0] p-3 text-left">
              <div className={`h-12 w-12 rounded-xl ${index ? "bg-[linear-gradient(145deg,#544a61,#c88c82,#d8d9cc)]" : "bg-[linear-gradient(145deg,#334c54,#b4c8bf,#d7b095)]"}`} />
              <span className="flex-1"><b className="block text-[12px] font-semibold text-[#263338]">{item.split(" · ")[0]}</b><small className="text-[10px] text-[#829092]">{item.split(" · ")[1]} · сегодня</small></span>
              <ChevronRight size={16} className="text-[#a3acab]" />
            </Action>
          ))}
        </div>
      </div>
    </>
  );

  const quick = (
    <>
      <Header title="Быстрая генерация" onBack={() => setQuickOpen(false)} onInfo={() => toast("Подсказка открыта")} />
      <div className="px-5 pb-28">
        <div className="mt-4 flex items-end justify-between">
          <div><p className="text-[11px] font-semibold uppercase tracking-[.14em] text-[#bd3d38]">Новый замысел</p><h1 className="mt-2 text-[30px] font-semibold leading-[1.02] tracking-[-.05em] text-[#263338]">Что создаём<br />сегодня?</h1></div>
          <span className="mb-1 rounded-full border border-[#d9d8d1] bg-[#f8f6f0] px-2.5 py-1.5 text-[10px] font-semibold text-[#687879]">{credits} кредита</span>
        </div>
        <div className="mt-6 grid grid-cols-3 gap-2">
          {(Object.keys(formatData) as Format[]).map((item) => {
            const data = formatData[item];
            const selected = format === item;
            return <Action key={item} onClick={() => setFormat(item)} className={`min-h-[119px] rounded-[20px] border p-3 text-left ${selected ? "border-[#bd3d38] bg-[#f3e1dd] shadow-[0_8px_20px_rgba(189,61,56,.1)]" : "border-[#ddd9d0] bg-[#f8f6f0]"}`}><span className={`grid h-9 w-9 place-items-center rounded-xl ${data.tint}`}>{data.icon}</span><b className={`mt-4 block text-[12px] font-semibold ${selected ? "text-[#a33e37]" : "text-[#263338]"}`}>{item}</b><small className="mt-1 block text-[9px] leading-3 text-[#829092]">{data.detail}</small></Action>;
          })}
        </div>
        <div className="mt-7 flex items-center justify-between"><div><p className="text-[12px] font-semibold text-[#526264]">Референс</p><p className="mt-1 text-[10px] text-[#829092]">Поможет поймать нужный тон</p></div>{attached && <Action onClick={() => setAttached(false)} className="text-[10px] font-semibold text-[#bd3d38]">Удалить</Action>}</div>
        <div className="mt-3"><ReferenceCard attached={attached} onClick={() => setAttached((value) => !value)} /></div>
        <div className="mt-6 flex items-center justify-between"><p className="text-[12px] font-semibold text-[#526264]">Опишите идею</p><span className="text-[10px] text-[#9aa5a3]">{prompt.length}/180</span></div>
        <div className="relative mt-3"><textarea value={prompt} maxLength={180} onChange={(event) => setPrompt(event.target.value)} className="h-[116px] w-full resize-none rounded-[21px] border border-[#d7d8d1] bg-[#fffdf8] p-4 pr-12 text-[12px] leading-5 text-[#526264] outline-none focus:border-[#bd3d38]" placeholder="Например: тихий рассвет в горах..." /><Sparkles size={17} className="absolute right-4 top-4 text-[#bd3d38]" /></div>
        <div className="mt-5 flex items-center justify-between rounded-2xl bg-[#e8efea] p-3.5"><div><p className="text-[10px] font-semibold text-[#56706f]">Готово к старту</p><p className="mt-1 text-[10px] text-[#71827d]">{formatData[format].cost} · результат появится в истории</p></div><Check size={17} className="text-[#56706f]" /></div>
        <Action onClick={generate} className="mt-3 flex w-full items-center justify-center gap-2 rounded-[18px] bg-[#c7433d] py-4 text-[13px] font-semibold text-[#fffaf3] shadow-[0_8px_18px_rgba(175,53,48,.2)]"><WandSparkles size={16} /> Создать {format.toLowerCase()} <Send size={14} /></Action>
      </div>
    </>
  );

  return (
    <main className="relative mx-auto h-[844px] w-full max-w-[390px] overflow-hidden bg-[#f4f2ec] font-['DM_Sans'] text-[#263338] shadow-2xl">
      <div className="h-full overflow-y-auto [scrollbar-width:none]">{quickOpen ? quick : home}</div>
      <BottomNav onCreate={() => setQuickOpen(true)} onToast={toast} />
      {notice && <div className="absolute bottom-[94px] left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#263338] px-4 py-2 text-[11px] font-bold text-[#f8f6f0] shadow-xl">{notice}</div>}
      {quickOpen && <Action onClick={() => setQuickOpen(false)} className="absolute right-5 top-[73px] z-10 grid h-7 w-7 place-items-center rounded-full bg-[#263338]/[.06] text-[#7b8988]" ariaLabel="Закрыть"><X size={14} /></Action>}
    </main>
  );
}

export default PorcelainQuickForgeRu;