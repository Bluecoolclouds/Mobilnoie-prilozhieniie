import { useState, type ReactNode } from "react";
import {
  Bell, Bookmark, BookmarkCheck, ChevronRight, CircleUserRound,
  Compass, Copy, Heart, Image as ImageIcon, Layers3, MessageCircle, Plus,
  Search, Send, UsersRound, WandSparkles, X,
} from "lucide-react";

type FeedTab = "Для вас" | "Подборки" | "Авторы";
type Modal = "create" | "collection" | "share" | null;

const posts = [
  {
    id: 1, title: "Тихий предмет", author: "Маша Королёва", handle: "@mashak",
    followers: "2,4 тыс.", meta: "Фото · 4 варианта", tone: "linear-gradient(145deg,#d9e2df,#f3c8ab 48%,#5c7071)",
    text: "Искала форму, которая выглядит найденной, а не придуманной.",
    likes: 184, comments: 16, collection: "Наблюдения за светом", initial: "МК",
  },
  {
    id: 2, title: "Город после дождя", author: "Илья Серов", handle: "@ilyaserov",
    followers: "8,1 тыс.", meta: "Видео · Realistic Pro", tone: "linear-gradient(145deg,#242e3d,#637d8e 48%,#d77967)",
    text: "Один промпт, пять секунд и ощущение, что город снова проснулся.",
    likes: 392, comments: 28, collection: "Кино на кончиках пальцев", initial: "ИС",
  },
  {
    id: 3, title: "Синий перерыв", author: "Ника В.", handle: "@nika_v",
    followers: "1,7 тыс.", meta: "Фото · Film grain", tone: "linear-gradient(145deg,#35566a,#b7c4be 56%,#e8b48d)",
    text: "Сохраняю этот оттенок на потом. Он пригодится для обложки.",
    likes: 96, comments: 9, collection: "Цветовые заметки", initial: "НВ",
  },
];

const collections = [
  { name: "Кино на кончиках пальцев", count: "28 работ", tone: "linear-gradient(135deg,#283746,#d67866)" },
  { name: "Наблюдения за светом", count: "42 работы", tone: "linear-gradient(135deg,#dfc6ab,#718887)" },
  { name: "Цветовые заметки", count: "16 работ", tone: "linear-gradient(135deg,#31556b,#d7ae91)" },
];

function Button({ children, className = "", onClick, ariaLabel }: { children: ReactNode; className?: string; onClick?: () => void; ariaLabel?: string }) {
  return <button aria-label={ariaLabel} onClick={onClick} className={`transition active:scale-[.97] ${className}`}>{children}</button>;
}

function Artwork({ tone, className = "", image = false }: { tone: string; className?: string; image?: boolean }) {
  return <div className={`relative overflow-hidden ${className}`} style={{ background: tone }}>
    {image && <img src="/__mockup/images/porcelain-social-stilllife.png" alt="" className="absolute inset-0 h-full w-full object-cover mix-blend-soft-light opacity-70" />}
    <div className="absolute -right-8 top-8 h-36 w-36 rounded-full border-[18px] border-[#f7ead8]/40" />
    <div className="absolute bottom-[-24px] left-[38%] h-36 w-20 -rotate-12 rounded-t-full bg-[#26383e]/45" />
    <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#20323a]/40 to-transparent" />
  </div>;
}

export default function PorcelainSocialStudioRu() {
  const [tab, setTab] = useState<FeedTab>("Для вас");
  const [modal, setModal] = useState<Modal>(null);
  const [saved, setSaved] = useState<number[]>([2]);
  const [liked, setLiked] = useState<number[]>([]);
  const [followed, setFollowed] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [prompt, setPrompt] = useState("");

  const flash = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 1800);
  };
  const toggle = (list: number[], id: number, setter: (next: number[]) => void) =>
    setter(list.includes(id) ? list.filter(item => item !== id) : [...list, id]);

  return (
    <main className="min-h-[100dvh] bg-[#d9e4df] p-0 text-[#27363b] sm:p-6" style={{ fontFamily: "'DM Sans', ui-sans-serif, sans-serif" }}>
      <div className="mx-auto min-h-[100dvh] w-full max-w-[430px] overflow-hidden bg-[#f7f4ed] shadow-[0_24px_80px_rgba(43,61,64,.18)] sm:min-h-[850px] sm:rounded-[32px]">
        <header className="flex items-center justify-between px-5 pb-3 pt-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.22em] text-[#bf4d43]">Porcelain</p>
            <h1 className="mt-1 text-[25px] font-semibold tracking-[-.05em]">Лента идей</h1>
          </div>
          <div className="flex gap-2">
            <Button ariaLabel="Поиск" onClick={() => flash("Поиск скоро откроется")} className="grid h-10 w-10 place-items-center rounded-full border border-[#d8d8cf] bg-[#fffdf8]"><Search size={17} /></Button>
            <Button ariaLabel="Уведомления" onClick={() => flash("Новых уведомлений нет")} className="relative grid h-10 w-10 place-items-center rounded-full border border-[#d8d8cf] bg-[#fffdf8]"><Bell size={17} /><i className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#c64842]" /></Button>
          </div>
        </header>

        <section className="px-5">
          <div className="flex items-center justify-between rounded-[20px] bg-[#e7eee8] px-4 py-3.5">
            <div className="flex items-center gap-3">
              <div className="grid h-9 w-9 place-items-center rounded-full bg-[#d7b49e] text-[10px] font-bold text-[#fff9ef]">ВЫ</div>
              <div><p className="text-[12px] font-bold">Ваше пространство</p><p className="mt-0.5 text-[10px] text-[#718083]">12 сохранений · 3 черновика</p></div>
            </div>
            <Button onClick={() => setModal("create")} className="flex items-center gap-1 rounded-full bg-[#c64842] px-3 py-2 text-[10px] font-bold text-[#fff9ef]"><Plus size={13} /> Создать</Button>
          </div>
        </section>

        <nav className="mt-5 flex gap-5 overflow-x-auto border-b border-[#dedbd2] px-5">
          {(["Для вас", "Подборки", "Авторы"] as FeedTab[]).map(item => (
            <Button key={item} onClick={() => setTab(item)} className={`relative whitespace-nowrap pb-3 text-[12px] font-bold ${tab === item ? "text-[#c64842]" : "text-[#809092]"}`}>
              {item}{tab === item && <span className="absolute inset-x-0 -bottom-px h-0.5 bg-[#c64842]" />}
            </Button>
          ))}
        </nav>

        <div className="px-5 pb-28 pt-4">
          {tab === "Для вас" && <div className="space-y-5">
            <div className="flex items-center justify-between"><p className="text-[11px] text-[#718083]">Подобрано по вашим сохранениям</p><Button onClick={() => flash("Лента обновлена")} className="flex items-center gap-1 text-[11px] font-bold text-[#c64842]">Настроить <ChevronRight size={13} /></Button></div>
            {posts.map((post, index) => (
              <article key={post.id} className="overflow-hidden rounded-[24px] border border-[#dedbd2] bg-[#fffdf8] shadow-[0_5px_20px_rgba(53,70,70,.05)]">
                <div className="relative">
                  <Artwork tone={post.tone} image={index === 0} className="h-[220px] w-full" />
                  <span className="absolute left-3 top-3 rounded-full bg-[#f8f5ed]/85 px-3 py-1.5 text-[10px] font-bold backdrop-blur-sm">{post.meta}</span>
                  <Button onClick={() => toggle(saved, post.id, setSaved)} ariaLabel="Сохранить работу" className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-[#f8f5ed]/90 text-[#c64842] backdrop-blur-sm">{saved.includes(post.id) ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}</Button>
                </div>
                <div className="p-4">
                  <div className="flex items-center gap-2">
                    <div className="grid h-8 w-8 place-items-center rounded-full bg-[#dbe5df] text-[9px] font-bold">{post.initial}</div>
                    <div className="min-w-0 flex-1"><p className="text-[11px] font-bold">{post.author}</p><p className="text-[9px] text-[#869294]">{post.handle} · {post.followers}</p></div>
                    <Button onClick={() => { setFollowed(followed.includes(post.handle) ? followed.filter(item => item !== post.handle) : [...followed, post.handle]); flash(followed.includes(post.handle) ? "Вы больше не подписаны" : "Вы подписались"); }} className={`rounded-full border px-3 py-1.5 text-[10px] font-bold ${followed.includes(post.handle) ? "border-[#d7b49e] bg-[#f3e3d8] text-[#a65849]" : "border-[#c64842] text-[#c64842]"}`}>{followed.includes(post.handle) ? "Вы подписаны" : "Подписаться"}</Button>
                  </div>
                  <h2 className="mt-3 text-[17px] font-semibold tracking-[-.03em]">{post.title}</h2>
                  <p className="mt-1 text-[11px] leading-[1.55] text-[#718083]">{post.text}</p>
                  <div className="mt-3 flex items-center gap-4 text-[10px] text-[#869294]">
                    <Button onClick={() => toggle(liked, post.id, setLiked)} className={`flex items-center gap-1 ${liked.includes(post.id) ? "text-[#c64842]" : ""}`}><Heart size={14} fill={liked.includes(post.id) ? "currentColor" : "none"} /> {post.likes + (liked.includes(post.id) ? 1 : 0)}</Button>
                    <Button onClick={() => flash("Комментарии откроются в полной версии")} className="flex items-center gap-1"><MessageCircle size={14} /> {post.comments}</Button>
                    <Button onClick={() => setModal("share")} className="ml-auto flex items-center gap-1"><Send size={14} /> Поделиться</Button>
                  </div>
                  <Button onClick={() => { setSaved(saved.includes(post.id) ? saved : [...saved, post.id]); flash(`Добавлено в «${post.collection}»`); }} className="mt-3 flex w-full items-center justify-between rounded-xl bg-[#f0f2eb] px-3 py-2.5 text-left"><span className="flex items-center gap-2 text-[10px] font-bold"><Layers3 size={14} className="text-[#bf4d43]" /> В подборку «{post.collection}»</span><ChevronRight size={14} className="text-[#bf4d43]" /></Button>
                </div>
              </article>
            ))}
          </div>}

          {tab === "Подборки" && <div className="space-y-4">
            <div className="flex items-end justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#bf4d43]">Ваши и чужие</p><h2 className="mt-1 text-[25px] font-semibold tracking-[-.05em]">Собрано с мыслью</h2></div><Button onClick={() => setModal("collection")} className="grid h-9 w-9 place-items-center rounded-full bg-[#c64842] text-[#fff9ef]"><Plus size={17} /></Button></div>
            {collections.map((item, index) => <Button key={item.name} onClick={() => flash(`Открыта подборка «${item.name}»`)} className="group flex w-full items-center gap-3 rounded-[21px] border border-[#dedbd2] bg-[#fffdf8] p-2 text-left"><Artwork tone={item.tone} className="h-20 w-20 shrink-0 rounded-[16px]" /><span className="flex-1"><span className="block max-w-[210px] text-[14px] font-bold leading-tight">{item.name}</span><span className="mt-1 block text-[10px] text-[#859294]">{item.count} · {index === 0 ? "от 1,2 тыс. авторов" : "сохранено вами"}</span></span><ChevronRight size={16} className="mr-2 text-[#bf4d43]" /></Button>)}
          </div>}

          {tab === "Авторы" && <div className="space-y-4">
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#bf4d43]">Люди, за которыми стоит следить</p>
            <h2 className="text-[25px] font-semibold tracking-[-.05em]">Авторы с почерком</h2>
            {posts.concat([{ ...posts[0], id: 4, author: "Олег Н.", handle: "@olegnoir", followers: "5,6 тыс.", initial: "ОН" }]).map(author => <div key={author.id} className="flex items-center gap-3 rounded-[20px] border border-[#dedbd2] bg-[#fffdf8] p-3"><div className="grid h-12 w-12 place-items-center rounded-full bg-[#d7b49e] text-[11px] font-bold text-[#fff9ef]">{author.initial}</div><div className="flex-1"><p className="text-[13px] font-bold">{author.author}</p><p className="text-[10px] text-[#869294]">{author.handle} · {author.followers} подписчиков</p><p className="mt-1 text-[10px] text-[#bf4d43]">{author.meta}</p></div><Button onClick={() => { setFollowed(followed.includes(author.handle) ? followed.filter(item => item !== author.handle) : [...followed, author.handle]); }} className={`rounded-full px-3 py-2 text-[10px] font-bold ${followed.includes(author.handle) ? "bg-[#e7eee8] text-[#738786]" : "bg-[#c64842] text-[#fff9ef]"}`}>{followed.includes(author.handle) ? "Подписка" : "Следить"}</Button></div>)}
          </div>}
        </div>

        <div className="fixed bottom-0 z-10 flex w-full max-w-[430px] items-center justify-around border-t border-[#dedbd2] bg-[#f7f4ed]/95 px-4 py-3 backdrop-blur-md sm:absolute sm:bottom-auto sm:mt-[-112px]">
          <Button onClick={() => setTab("Для вас")} className={`flex flex-col items-center gap-1 text-[9px] font-bold ${tab === "Для вас" ? "text-[#c64842]" : "text-[#8a9797]"}`}><Compass size={19} />Лента</Button>
          <Button onClick={() => setTab("Подборки")} className={`flex flex-col items-center gap-1 text-[9px] font-bold ${tab === "Подборки" ? "text-[#c64842]" : "text-[#8a9797]"}`}><Bookmark size={19} />Сохранения</Button>
          <Button onClick={() => setModal("create")} className="grid h-12 w-12 -translate-y-4 place-items-center rounded-full bg-[#c64842] text-[#fff9ef] shadow-[0_8px_18px_rgba(198,72,66,.25)]"><Plus size={22} /></Button>
          <Button onClick={() => setTab("Авторы")} className={`flex flex-col items-center gap-1 text-[9px] font-bold ${tab === "Авторы" ? "text-[#c64842]" : "text-[#8a9797]"}`}><UsersRound size={19} />Авторы</Button>
          <Button onClick={() => flash("Профиль готовится")} className="flex flex-col items-center gap-1 text-[9px] font-bold text-[#8a9797]"><CircleUserRound size={19} />Профиль</Button>
        </div>

        {modal && <div className="absolute inset-0 z-20 flex items-end bg-[#26383e]/25 p-3 backdrop-blur-[2px]" onClick={() => setModal(null)}>
          <div onClick={event => event.stopPropagation()} className="w-full rounded-[26px] bg-[#f7f4ed] p-5 shadow-2xl">
            <div className="mx-auto h-1 w-9 rounded-full bg-[#c7cbc2]" />
            <div className="mt-4 flex items-start justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#bf4d43]">{modal === "create" ? "Из вдохновения — в работу" : modal === "collection" ? "Новая подборка" : "Поделиться идеей"}</p><h3 className="mt-1 text-[24px] font-semibold tracking-[-.05em]">{modal === "create" ? "Что создаём?" : modal === "collection" ? "Соберите свой маршрут" : "Отправить работу"}</h3></div><Button onClick={() => setModal(null)}><X size={18} /></Button></div>
            {modal === "create" && <div className="mt-5 grid grid-cols-2 gap-2"><Button onClick={() => { setModal(null); flash("Открыт генератор фото"); }} className="rounded-2xl bg-[#e5eee8] p-4 text-left"><ImageIcon size={19} className="text-[#bf4d43]" /><b className="mt-5 block text-[13px]">Фото</b><small className="mt-1 block text-[10px] text-[#758587]">Материал для идеи</small></Button><Button onClick={() => { setModal(null); flash("Открыт генератор видео"); }} className="rounded-2xl bg-[#f0dfd7] p-4 text-left"><WandSparkles size={19} className="text-[#bf4d43]" /><b className="mt-5 block text-[13px]">Видео</b><small className="mt-1 block text-[10px] text-[#758587]">Оживить сохранённое</small></Button></div>}
            {modal === "collection" && <><input autoFocus value={prompt} onChange={event => setPrompt(event.target.value)} placeholder="Например, «Кадры для выставки»" className="mt-5 w-full rounded-xl border border-[#d7d9d0] bg-[#fffdf8] px-4 py-3 text-[12px] outline-none focus:border-[#c64842]" /><Button onClick={() => { setModal(null); setPrompt(""); flash("Подборка создана"); }} className="mt-3 w-full rounded-xl bg-[#c64842] py-3.5 text-[12px] font-bold text-[#fff9ef]">Создать подборку</Button></>}
            {modal === "share" && <div className="mt-5 space-y-2"><Button onClick={() => { setModal(null); flash("Ссылка скопирована"); }} className="flex w-full items-center gap-3 rounded-xl bg-[#e7eee8] p-3 text-[12px] font-bold"><Copy size={16} /> Скопировать ссылку</Button><Button onClick={() => { setModal(null); flash("Работа отправлена"); }} className="flex w-full items-center gap-3 rounded-xl bg-[#f0dfd7] p-3 text-[12px] font-bold"><Send size={16} /> Отправить другу</Button></div>}
          </div>
        </div>}
        {notice && <div className="absolute bottom-24 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#27363b] px-4 py-2 text-[11px] font-bold text-[#fff9ef] shadow-xl">{notice}</div>}
      </div>
    </main>
  );
}