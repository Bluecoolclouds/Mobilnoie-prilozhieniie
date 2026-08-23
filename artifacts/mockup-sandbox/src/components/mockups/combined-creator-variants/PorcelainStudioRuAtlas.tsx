import { useMemo, useState, type MouseEvent, type ReactNode } from "react";
import {
  Archive,
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Clock3,
  Command,
  Copy,
  FileClock,
  Filter,
  Grid2X2,
  Heart,
  History,
  Image as ImageIcon,
  LayoutList,
  Link2,
  MoreHorizontal,
  Search,
  Share2,
  Sparkles,
  Tag,
  X,
} from "lucide-react";

type Asset = {
  id: string;
  title: string;
  type: string;
  meta: string;
  palette: string;
  note: string;
  tags: string[];
};

const assets: Asset[] = [
  { id: "PS-042", title: "Медленный свет", type: "КАДР · 04:12", meta: "Ритуалы / весна 24", palette: "linear-gradient(135deg,#9db1ae,#dec6ae 54%,#b75a4e)", note: "Свет не объясняет объект — он его обнаруживает.", tags: ["синий час", "тактильность", "натуральный свет"] },
  { id: "PS-038", title: "След большого пальца", type: "МУДБОРД · 18 ИЗОБР.", meta: "Материал / ceramic", palette: "linear-gradient(135deg,#d8c7b7,#7e9894 54%,#344c54)", note: "Поверхность должна ощущаться раньше, чем становится видимой.", tags: ["глазурь", "руки", "макро"] },
  { id: "PS-031", title: "Тепло в тени", type: "КАДР · 01:08", meta: "Дом внутри / film", palette: "linear-gradient(135deg,#556b71,#bea397 50%,#e5d5c8)", note: "Тёмный кадр с тихим, почти телесным контрастом.", tags: ["тень", "интерьер", "пауза"] },
  { id: "PS-027", title: "Линия ладони", type: "РЕФЕРЕНС · 07 ИЗОБР.", meta: "Жест / campaign 09", palette: "linear-gradient(135deg,#ebd6c4,#b77f74 52%,#6c7e7c)", note: "Никакой демонстрации. Только жест, который остаётся после.", tags: ["жест", "кожа", "контакт"] },
  { id: "PS-019", title: "Край формы", type: "КАДР · 00:14", meta: "Тишина / objects", palette: "linear-gradient(135deg,#c6d0c7,#8d9b91 45%,#d1a397)", note: "Снимок на границе между предметом и воздухом.", tags: ["форма", "воздух", "пастель"] },
  { id: "PS-011", title: "Память поверхности", type: "ИСТОЧНИК · 12 СТР.", meta: "Архив / atelier 1986", palette: "linear-gradient(135deg,#dbbfaa,#d2d4c6 50%,#70868a)", note: "Собрано из записей мастерской и полевых заметок.", tags: ["архив", "история", "мастерская"] },
];

function Button({ children, className = "", onClick, title }: { children: ReactNode; className?: string; onClick?: (event?: MouseEvent<HTMLButtonElement>) => void; title?: string }) {
  return <button title={title} onClick={onClick} className={`transition active:scale-[.98] ${className}`}>{children}</button>;
}

function Thumb({ asset, large = false }: { asset: Asset; large?: boolean }) {
  return <div className={`relative overflow-hidden ${large ? "rounded-[20px]" : "rounded-[12px]"}`} style={{ background: asset.palette, height: large ? 286 : 136 }}>
    <div className="absolute -right-8 top-4 h-28 w-28 rounded-full border-[13px] border-[#f4e9dc]/65" />
    <div className="absolute bottom-[-22px] left-[33%] h-36 w-24 -rotate-[16deg] rounded-t-full bg-[#293e43]/60" />
    <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-[#293e43]/45 to-transparent" />
    <span className="absolute bottom-3 left-3 rounded-full bg-[#f8f5ed]/75 px-2 py-1 text-[9px] font-bold tracking-[.1em] text-[#34494c] backdrop-blur">{asset.id}</span>
  </div>;
}

export function PorcelainStudioRuAtlas() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("Все");
  const [selectedId, setSelectedId] = useState("PS-042");
  const [saved, setSaved] = useState<string[]>(["PS-038"]);
  const [showHistory, setShowHistory] = useState(false);
  const [notice, setNotice] = useState("");
  const [grid, setGrid] = useState(true);
  const [showFilters, setShowFilters] = useState(false);

  const filtered = useMemo(() => assets.filter((asset) => {
    const haystack = `${asset.title} ${asset.type} ${asset.meta} ${asset.tags.join(" ")}`.toLowerCase();
    return haystack.includes(query.toLowerCase()) && (filter === "Все" || asset.type.includes(filter.toUpperCase()));
  }), [filter, query]);
  const selected = assets.find((asset) => asset.id === selectedId) ?? assets[0];
  const toast = (text: string) => { setNotice(text); window.setTimeout(() => setNotice(""), 1800); };

  return <main className="min-h-[844px] w-full overflow-hidden bg-[#f1eee6] font-['DM_Sans'] text-[#293b3f]">
    <div className="mx-auto flex min-h-[844px] max-w-[1420px]">
      <aside className="hidden w-[244px] shrink-0 border-r border-[#d7d5cd] bg-[#e8ebe4] px-5 py-6 lg:flex lg:flex-col">
        <div className="flex items-center gap-3"><div className="grid h-9 w-9 place-items-center rounded-[13px] bg-[#bd473f] font-['Playfair_Display'] text-xl text-[#fff8ed]">P</div><div><p className="font-['Playfair_Display'] text-[17px]">Porcelain</p><p className="text-[9px] font-bold tracking-[.2em] text-[#71817e]">STUDIO / ASSET LIBRARY</p></div></div>
        <div className="mt-12 space-y-1">
          {[["Библиотека", Grid2X2], ["Mood references", Sparkles], ["Кампании", ImageIcon], ["Коллекции", Tag]].map(([label, Icon]) => <Button key={label as string} onClick={() => toast(`${label} открыто`)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[12px] font-bold ${label === "Библиотека" ? "bg-[#f4f1e9] text-[#bd473f] shadow-sm" : "text-[#6f7e7b] hover:bg-[#f2f0e8]"}`}><Icon size={16}/>{label as string}</Button>)}
        </div>
        <div className="mt-auto space-y-1 border-t border-[#d2d8d1] pt-5">
          <Button onClick={() => toast("История синхронизирована")} className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-[11px] font-bold text-[#71817e]"><History size={16}/>История действий</Button>
          <Button onClick={() => toast("Справка Porcelain")} className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-[11px] font-bold text-[#71817e]"><CircleHelp size={16}/>Как это устроено</Button>
          <div className="mt-5 flex items-center gap-2 rounded-xl bg-[#d9e2dc] p-3"><div className="grid h-7 w-7 place-items-center rounded-full bg-[#bd473f] text-[10px] font-bold text-white">МК</div><div className="min-w-0"><p className="truncate text-[11px] font-bold">Марина Коваль</p><p className="text-[9px] text-[#778781]">Креативная команда</p></div><MoreHorizontal size={15} className="ml-auto text-[#83918d]"/></div>
        </div>
      </aside>

      <section className="min-w-0 flex-1">
        <header className="flex items-center justify-between border-b border-[#d7d5cd] px-5 py-5 md:px-9">
          <div><p className="text-[10px] font-bold tracking-[.17em] text-[#bd473f]">PORCELAIN / 02</p><h1 className="mt-1 font-['Playfair_Display'] text-[29px] leading-none md:text-[34px]">Библиотека ощущений</h1></div>
          <div className="flex items-center gap-2"><Button onClick={() => toast("Ссылка скопирована")} className="hidden items-center gap-2 rounded-full border border-[#cecfc7] px-3 py-2 text-[10px] font-bold text-[#71807d] md:flex"><Share2 size={14}/>Поделиться</Button><Button onClick={() => setShowHistory(true)} className="grid h-9 w-9 place-items-center rounded-full border border-[#cecfc7] bg-[#f7f4ec] text-[#657572]"><Clock3 size={16}/></Button></div>
        </header>
        <div className="flex flex-col gap-4 px-5 py-5 md:flex-row md:items-center md:px-9">
          <div className="relative max-w-[620px] flex-1"><Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#8b9994]"/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Найти свет, жест, материал или кампанию…" className="h-12 w-full rounded-2xl border border-[#d1d3c9] bg-[#f8f6f0] pl-11 pr-12 text-[12px] text-[#34474b] outline-none placeholder:text-[#9aa5a0] focus:border-[#bd473f]"/><span className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1 rounded-md bg-[#e9e9e0] px-1.5 py-1 text-[9px] font-bold text-[#8b9994]"><Command size={11}/> K</span></div>
          <div className="flex items-center gap-2"><Button onClick={() => setShowFilters(!showFilters)} className={`flex items-center gap-2 rounded-xl border px-3 py-3 text-[11px] font-bold ${showFilters ? "border-[#bd473f] bg-[#f7ddd5] text-[#a73d38]" : "border-[#d1d3c9] bg-[#f8f6f0] text-[#6d7d79]"}`}><Filter size={14}/>Фильтр</Button><div className="flex rounded-xl border border-[#d1d3c9] bg-[#f8f6f0] p-1"><Button onClick={() => setGrid(true)} className={`rounded-lg p-2 ${grid ? "bg-[#e1e7df] text-[#bd473f]" : "text-[#94a09b]"}`}><Grid2X2 size={15}/></Button><Button onClick={() => setGrid(false)} className={`rounded-lg p-2 ${!grid ? "bg-[#e1e7df] text-[#bd473f]" : "text-[#94a09b]"}`}><LayoutList size={15}/></Button></div></div>
        </div>
        {showFilters && <div className="mx-5 mb-4 flex flex-wrap gap-2 rounded-2xl border border-[#d5d7ce] bg-[#e6ece5] p-3 md:mx-9"><span className="mr-2 self-center text-[10px] font-bold uppercase tracking-[.12em] text-[#788782]">Тип</span>{["Все", "Кадр", "Мудборд", "Референс", "Источник"].map((item) => <Button key={item} onClick={() => setFilter(item)} className={`rounded-full px-3 py-2 text-[10px] font-bold ${filter === item ? "bg-[#293b3f] text-[#f8f4eb]" : "bg-[#f5f3eb] text-[#6f807c]"}`}>{item}</Button>)}</div>}
        <div className="grid grid-cols-1 gap-7 px-5 pb-12 md:px-9 xl:grid-cols-[minmax(0,1fr)_330px]">
          <div><div className="mb-4 flex items-center justify-between"><p className="text-[11px] font-bold text-[#75847f]"><span className="text-[#293b3f]">{filtered.length}</span> найдено в библиотеке</p><Button onClick={() => toast("Сортировка: недавно добавленные")} className="flex items-center gap-1 text-[10px] font-bold text-[#87938f]">Недавно добавленные<ChevronDown size={13}/></Button></div>
            <div className={grid ? "grid grid-cols-1 gap-4 sm:grid-cols-2" : "space-y-3"}>{filtered.map((asset) => <article key={asset.id} onClick={() => setSelectedId(asset.id)} className={`group cursor-pointer rounded-[18px] border bg-[#f8f6ef] p-2.5 transition hover:-translate-y-0.5 hover:shadow-lg ${asset.id === selected.id ? "border-[#bd473f] shadow-[0_0_0_2px_#bd473f22]" : "border-[#d9d8d0]"}`}><div className={grid ? "" : "flex gap-3"}><Thumb asset={asset}/><div className={grid ? "px-1.5 pb-1 pt-3" : "flex-1 pt-1"}><div className="flex items-start justify-between gap-2"><div><p className="text-[9px] font-bold tracking-[.12em] text-[#a05d55]">{asset.type}</p><h2 className="mt-1 font-['Playfair_Display'] text-[20px]">{asset.title}</h2></div><Button onClick={(e) => { e?.stopPropagation(); setSaved((current) => current.includes(asset.id) ? current.filter((id) => id !== asset.id) : [...current, asset.id]); }} className={`p-1 ${saved.includes(asset.id) ? "text-[#bd473f]" : "text-[#a5afaa]"}`}><Bookmark size={15} fill={saved.includes(asset.id) ? "currentColor" : "none"}/></Button></div><p className="mt-1 text-[10px] text-[#82908b]">{asset.meta}</p>{!grid && <p className="mt-2 text-[11px] leading-5 text-[#6a7b78]">{asset.note}</p>}</div></div></article>)}</div>
            {filtered.length === 0 && <div className="rounded-2xl border border-dashed border-[#c7ccc2] bg-[#e8ede7] p-10 text-center"><Search className="mx-auto text-[#bd473f]" size={22}/><p className="mt-3 font-['Playfair_Display'] text-xl">Тихо. Ничего не найдено.</p><Button onClick={() => { setQuery(""); setFilter("Все"); }} className="mt-3 text-[11px] font-bold text-[#bd473f]">Очистить поиск</Button></div>}
          </div>
          <aside className="rounded-[22px] border border-[#d5d5cc] bg-[#e5ebe4] p-3 xl:sticky xl:top-5 xl:h-fit"><div className="relative"><Thumb asset={selected} large/><Button onClick={() => toast("Открыт полноразмерный просмотр")} className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-[#f8f5ed]/80 text-[#3b4e50] backdrop-blur"><ArrowUpRight size={15}/></Button></div><div className="px-2 pb-2 pt-5"><div className="flex items-start justify-between"><div><p className="text-[9px] font-bold tracking-[.14em] text-[#a05d55]">{selected.type}</p><h2 className="mt-1 font-['Playfair_Display'] text-[27px]">{selected.title}</h2></div><Button onClick={() => toast("Добавлено в избранное")} className="rounded-full bg-[#d7e0d8] p-2 text-[#bd473f]"><Heart size={16}/></Button></div><p className="mt-1 text-[10px] text-[#74847e]">{selected.meta}</p><p className="mt-5 border-l-2 border-[#bd473f] pl-3 text-[12px] leading-5 text-[#5d706c]">«{selected.note}»</p><div className="mt-5 flex flex-wrap gap-1.5">{selected.tags.map(tag => <span key={tag} className="rounded-full bg-[#d6e1d9] px-2.5 py-1.5 text-[9px] font-bold text-[#73827c]">#{tag}</span>)}</div><div className="mt-6 border-t border-[#cdd5cd] pt-4"><p className="text-[9px] font-bold uppercase tracking-[.14em] text-[#8a9892]">Связано с</p><Button onClick={() => toast("Переход в кампанию «Ритуалы»")} className="mt-2 flex w-full items-center justify-between rounded-xl bg-[#d8e2da] px-3 py-3 text-left text-[11px] font-bold text-[#506360]"><span className="flex items-center gap-2"><Link2 size={14} className="text-[#bd473f]"/>Кампания «Ритуалы»</span><ChevronRight size={14}/></Button><Button onClick={() => setShowHistory(true)} className="mt-2 flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-[11px] font-bold text-[#6c7c78] hover:bg-[#d8e2da]"><span className="flex items-center gap-2"><FileClock size={14}/>История происхождения</span><ChevronRight size={14}/></Button></div></div></aside>
        </div>
      </section>
    </div>
    {showHistory && <div className="fixed inset-0 z-20 flex items-end justify-center bg-[#293b3f]/25 p-4 md:items-center" onClick={() => setShowHistory(false)}><div onClick={(e) => e.stopPropagation()} className="w-full max-w-[470px] rounded-[24px] border border-[#d3d5cb] bg-[#f7f4eb] p-6 shadow-2xl"><div className="flex items-start justify-between"><div><p className="text-[10px] font-bold tracking-[.15em] text-[#bd473f]">ПРОИСХОЖДЕНИЕ / {selected.id}</p><h3 className="mt-1 font-['Playfair_Display'] text-[27px]">Как этот кадр здесь оказался</h3></div><Button onClick={() => setShowHistory(false)} className="text-[#72827e]"><X size={18}/></Button></div><div className="mt-6 space-y-5">{[["Сегодня, 14:32", "Добавлен в библиотеку", "Марина Коваль · из кампании «Ритуалы»"],["12 мая 2024", "Связан с mood references", "Сохранена подборка «След большого пальца»"],["03 мая 2024", "Первый рендер", "Модель: PS Vision 2 · 4 варианта"]].map(([date, title, by], i) => <div key={title} className="flex gap-3"><div className={`mt-1 grid h-6 w-6 shrink-0 place-items-center rounded-full ${i === 0 ? "bg-[#bd473f] text-white" : "bg-[#dbe4dc] text-[#73837c]"}`}>{i === 0 ? <Check size={13}/> : <Archive size={13}/>}</div><div><p className="text-[9px] font-bold tracking-[.12em] text-[#a0a9a3]">{date}</p><p className="mt-1 text-[12px] font-bold">{title}</p><p className="mt-0.5 text-[10px] text-[#80908b]">{by}</p></div></div>)}</div><Button onClick={() => { setShowHistory(false); toast("Ссылка на происхождение скопирована"); }} className="mt-7 flex w-full items-center justify-center gap-2 rounded-xl bg-[#293b3f] py-3.5 text-[11px] font-bold text-[#f6f1e7]"><Copy size={14}/>Скопировать историю</Button></div></div>}
    {notice && <div className="fixed bottom-6 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#293b3f] px-4 py-2.5 text-[11px] font-bold text-[#f8f4eb] shadow-xl"><Check size={14} className="text-[#d8a79b]"/>{notice}</div>}
  </main>;
}

export default PorcelainStudioRuAtlas;