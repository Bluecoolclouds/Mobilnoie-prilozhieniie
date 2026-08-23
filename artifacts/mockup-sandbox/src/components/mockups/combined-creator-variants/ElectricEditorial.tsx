import { useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Clapperboard,
  Clock3,
  Copy,
  Film,
  Grid2X2,
  Image as ImageIcon,
  Layers3,
  Plus,
  Send,
  Settings2,
  Sparkles,
  WandSparkles,
  X,
} from "lucide-react";

type View = "create" | "campaign" | "library" | "profile";
type Mode = "Text to Image" | "Image to Image" | "Image to Video";
type Board = "Shots" | "Mood" | "Approvals";

const ink = "#111318";
const paper = "#f4f2ec";
const cobalt = "#2946d3";
const lime = "#c6f34a";
const lilac = "#d9d7ff";

function Button({ children, onClick, className = "", disabled = false }: { children: ReactNode; onClick?: () => void; className?: string; disabled?: boolean }) {
  return <button disabled={disabled} onClick={onClick} className={`transition active:translate-y-px disabled:opacity-40 ${className}`}>{children}</button>;
}

function Art({ variant = 0, className = "" }: { variant?: number; className?: string }) {
  const backgrounds = [
    "linear-gradient(135deg,#254bd8 0%,#6a75e9 42%,#b8ef51 43%,#0e1323 100%)",
    "linear-gradient(145deg,#111318 0%,#263cc0 35%,#d9d7ff 36%,#c6f34a 100%)",
    "linear-gradient(135deg,#c6f34a 0%,#7587ee 44%,#111318 45%,#202b77 100%)",
    "linear-gradient(150deg,#d9d7ff 0%,#2946d3 49%,#161b2c 50%,#c6f34a 100%)",
  ];
  return <div className={`relative overflow-hidden ${className}`} style={{ background: backgrounds[variant % backgrounds.length] }}>
    <div className="absolute -right-8 top-5 h-28 w-28 rounded-full border-[17px] border-[#f4f2ec]/70" />
    <div className="absolute bottom-[-32px] left-[27%] h-40 w-24 rotate-[24deg] rounded-t-full bg-[#10131c]/80" />
    <div className="absolute left-4 top-4 h-2 w-2 rounded-full bg-[#c6f34a]" />
    <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#0d1019]/55 to-transparent" />
  </div>;
}

function Header({ title, kicker, onSettings }: { title: string; kicker: string; onSettings?: () => void }) {
  return <header className="flex items-start justify-between px-5 pt-6">
    <div><p className="text-[9px] font-bold tracking-[.22em] text-[#6873b8]">{kicker}</p><h1 className="mt-1 text-[27px] font-black leading-none tracking-[-.06em]">{title}</h1></div>
    <Button onClick={onSettings} className="grid h-9 w-9 place-items-center rounded-full border border-[#d4d2c9] bg-[#fbfaf6] text-[#343b6a]"><Settings2 size={16}/></Button>
  </header>;
}

export function ElectricEditorial() {
  const [view, setView] = useState<View>("create");
  const [mode, setMode] = useState<Mode>("Text to Image");
  const [board, setBoard] = useState<Board>("Shots");
  const [prompt, setPrompt] = useState("Chrome bird on a midnight cinema marquee, direct flash, wet pavement");
  const [credits, setCredits] = useState(8);
  const [generated, setGenerated] = useState(false);
  const [attached, setAttached] = useState(false);
  const [approved, setApproved] = useState(false);
  const [notice, setNotice] = useState("");
  const [sheet, setSheet] = useState<"upgrade" | "shot" | null>(null);

  const act = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(""), 1800); };
  const modes: [Mode, ReactNode, string][] = [
    ["Text to Image", <WandSparkles size={17}/>, "Start with a thought"],
    ["Image to Image", <ImageIcon size={17}/>, "Remix a reference"],
    ["Image to Video", <Film size={17}/>, "Add six seconds"],
  ];

  const renderCreate = () => <div className="px-5 pb-28">
    <div className="mt-5 flex items-center justify-between rounded-2xl bg-[#111318] px-4 py-3 text-paper">
      <div><p className="text-[9px] font-bold tracking-[.18em] text-[#aab7ff]">FREE STUDIO</p><p className="mt-1 text-[12px] font-bold">8 / 10 starter credits</p></div>
      <Button onClick={() => setSheet("upgrade")} className="flex items-center gap-1 rounded-full bg-[#c6f34a] px-3 py-2 text-[10px] font-black text-[#111318]">Upgrade <ArrowUpRight size={13}/></Button>
    </div>
    <section className="mt-5">
      <div className="flex items-end justify-between"><div><p className="text-[10px] font-black tracking-[.17em] text-[#6873b8]">QUICK CREATE / 01</p><h2 className="mt-1 text-[39px] font-black leading-[.88] tracking-[-.08em]">Make the<br/><span className="text-[#2946d3]">first move.</span></h2></div><span className="mb-1 rounded-full border border-[#2946d3] px-2 py-1 text-[9px] font-black text-[#2946d3]">FAST LANE</span></div>
      <div className="mt-5 overflow-hidden rounded-[25px] bg-[#2946d3] p-4 text-paper">
        <div className="flex items-center justify-between"><p className="text-[10px] font-black tracking-[.15em] text-[#c6f34a]">PROMPT / {mode === "Text to Image" ? "01" : mode === "Image to Image" ? "02" : "03"}</p><Sparkles size={17} className="text-[#c6f34a]"/></div>
        <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} className="mt-4 h-[93px] w-full resize-none bg-transparent text-[16px] font-bold leading-6 outline-none placeholder:text-[#aeb8ed]" />
        <div className="mt-3 flex gap-2"><Button onClick={() => setAttached(!attached)} className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-[10px] font-black ${attached ? "bg-[#c6f34a] text-[#111318]" : "bg-[#1e359e] text-paper"}`}>{attached ? <Check size={14}/> : <Plus size={14}/>} {attached ? "Reference linked" : "Add reference"}</Button><Button onClick={() => setPrompt("A tiny red umbrella crossing a cobalt desert, graphic shadows")} className="grid w-12 place-items-center rounded-xl bg-[#1e359e]"><Sparkles size={16}/></Button></div>
        <Button onClick={() => { if (credits > 0) { setCredits(credits - 2); setGenerated(true); act("Generation added to Arrival"); } else setSheet("upgrade"); }} className="mt-3 flex w-full items-center justify-between rounded-xl bg-[#c6f34a] px-4 py-3.5 text-[12px] font-black text-[#111318]"><span>Generate / 2 credits</span><ArrowUpRight size={17}/></Button>
      </div>
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">{modes.map(([name, icon, sub]) => <Button key={name} onClick={() => setMode(name)} className={`flex min-w-[136px] flex-col items-start gap-2 rounded-2xl border p-3 text-left ${mode === name ? "border-[#2946d3] bg-[#d9d7ff]" : "border-[#d8d6cd] bg-[#fbfaf6]"}`}><span className="text-[#2946d3]">{icon}</span><b className="text-[11px] leading-3">{name}</b><small className="text-[9px] text-[#656672]">{sub}</small></Button>)}</div>
    </section>
    {generated && <section className="mt-7"><div className="flex items-center justify-between"><p className="text-[10px] font-black tracking-[.17em] text-[#6873b8]">JUST MADE / LINKED TO ARRIVAL</p><Button onClick={() => setView("library")} className="text-[10px] font-black text-[#2946d3]">Library <ChevronRight size={13} className="inline"/></Button></div><div className="mt-3 flex gap-3 rounded-2xl border border-[#d8d6cd] bg-[#fbfaf6] p-2"><Art variant={1} className="h-[105px] w-[88px] rounded-xl"/><div className="flex-1 py-1"><p className="text-[9px] font-black tracking-[.16em] text-[#2946d3]">TAKE 04 · IMAGE</p><h3 className="mt-1 text-[17px] font-black tracking-[-.04em]">Chrome bird</h3><p className="mt-1 text-[10px] leading-4 text-[#62636d]">Saved into <b className="text-[#111318]">Lumen launch</b></p><Button onClick={() => setView("campaign")} className="mt-3 text-[10px] font-black text-[#2946d3]">Open in board <ArrowUpRight size={12} className="inline"/></Button></div></div></section>}
    <section className="mt-7"><div className="flex items-center justify-between"><p className="text-[10px] font-black tracking-[.17em] text-[#6873b8]">BURSTS IN PROGRESS</p><span className="text-[10px] font-bold text-[#898994]">2 active</span></div><div className="mt-3 grid grid-cols-2 gap-3"><div><Art variant={2} className="aspect-[1.1] rounded-2xl"/><p className="mt-2 text-[11px] font-black">Soft launch / 03</p><p className="text-[9px] text-[#757681]">Image to Video · 61%</p></div><div><Art variant={3} className="aspect-[1.1] rounded-2xl"/><p className="mt-2 text-[11px] font-black">Arrival / 04</p><p className="text-[9px] text-[#757681]">Ready to review</p></div></div></section>
  </div>;

  const renderCampaign = () => <div className="px-5 pb-28">
    <div className="mt-5 flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-lg bg-[#2946d3] text-[#c6f34a]"><Clapperboard size={16}/></span><div><p className="text-[9px] font-black tracking-[.18em] text-[#6873b8]">CAMPAIGN / LUMEN LAUNCH</p><p className="text-[11px] font-black">Fast ideas, one clean arc.</p></div></div>
    <div className="mt-6 flex gap-2">{(["Shots", "Mood", "Approvals"] as Board[]).map(item => <Button key={item} onClick={() => setBoard(item)} className={`rounded-full px-4 py-2 text-[10px] font-black ${board === item ? "bg-[#111318] text-[#c6f34a]" : "border border-[#d5d3ca] text-[#70717d]"}`}>{item}{item === "Approvals" && <span className="ml-1 rounded bg-[#c6f34a] px-1 text-[#111318]">2</span>}</Button>)}</div>
    {board === "Shots" && <><div className="mt-5 flex items-center justify-between"><p className="text-[10px] font-black tracking-[.17em] text-[#6873b8]">SHOT BOARD / 04 CARDS</p><Button onClick={() => setSheet("shot")} className="flex items-center gap-1 text-[10px] font-black text-[#2946d3]"><Plus size={14}/> Add shot</Button></div><div className="mt-3 flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none]">{["Arrival", "The turn", "Orbit", "Afterglow"].map((x, i) => <Button key={x} onClick={() => act(`${x} selected`)} className="w-[105px] shrink-0 text-left"><Art variant={i} className="h-[125px] rounded-2xl"/><p className="mt-2 text-[11px] font-black"><span className="mr-1 text-[#2946d3]">0{i + 1}</span>{x}</p></Button>)}</div><article className="mt-5 rounded-[22px] bg-[#111318] p-4 text-paper"><div className="flex gap-3"><Art variant={1} className="h-[91px] w-[80px] shrink-0 rounded-xl"/><div><p className="text-[9px] font-black tracking-[.17em] text-[#c6f34a]">SCENE 01 · 0:00—0:04</p><h3 className="mt-1 text-[23px] font-black tracking-[-.06em]">Arrival</h3><p className="mt-1 text-[10px] text-[#b5b8c8]">Chrome bird lands the campaign world.</p></div></div><div className="mt-4 border-t border-[#343744] pt-3"><p className="text-[11px] leading-5 text-[#d9d9df]">“Let the first frame feel like a found object.”</p><div className="mt-3 flex gap-2"><Button onClick={() => act("Prompt copied")} className="flex items-center gap-1 rounded-lg bg-[#252936] px-3 py-2 text-[9px] font-black"><Copy size={12}/> Copy prompt</Button><Button onClick={() => setView("create")} className="rounded-lg bg-[#c6f34a] px-3 py-2 text-[9px] font-black text-[#111318]">Open in creator</Button></div></div></article><div className="mt-4 rounded-2xl border border-[#d8d6cd] bg-[#d9d7ff] p-4"><div className="flex items-center justify-between"><p className="text-[10px] font-black tracking-[.15em] text-[#2946d3]">CAMPAIGN PULSE</p><span className="text-[11px] font-black">72%</span></div><div className="mt-3 h-2 rounded-full bg-[#b5b4dc]"><div className="h-full w-[72%] rounded-full bg-[#2946d3]"/></div><p className="mt-2 text-[10px] text-[#4c4d74]">4 bursts made · 2 calls left</p></div></>}
    {board === "Mood" && <><div className="mt-6 flex items-end justify-between"><div><p className="text-[10px] font-black tracking-[.17em] text-[#6873b8]">VISUAL NORTH STAR</p><h2 className="mt-1 text-[27px] font-black leading-none tracking-[-.06em]">Cobalt daylight,<br/>acid afterimage.</h2></div><Button onClick={() => act("Reference added")} className="grid h-9 w-9 place-items-center rounded-full bg-[#c6f34a]"><Plus size={17}/></Button></div><div className="mt-5 grid grid-cols-2 gap-3"><Art variant={0} className="h-[175px] rounded-2xl"/><Art variant={3} className="mt-6 h-[146px] rounded-2xl"/><Art variant={2} className="h-[135px] rounded-2xl"/><Art variant={1} className="-mt-6 h-[175px] rounded-2xl"/></div><div className="mt-5 rounded-2xl border border-[#d8d6cd] bg-[#fbfaf6] p-4"><p className="text-[10px] font-black tracking-[.15em] text-[#2946d3]">ART DIRECTION NOTE</p><p className="mt-2 text-[13px] font-bold leading-5">Hard daylight, graphic shadows, one impossible green detail.</p></div></>}
    {board === "Approvals" && <><p className="mt-6 text-[10px] font-black tracking-[.17em] text-[#6873b8]">RELEASE CHECKPOINTS</p><h2 className="mt-1 text-[30px] font-black leading-none tracking-[-.07em]">Two quick calls<br/>before publish.</h2><div className="mt-5 space-y-3">{[["Mood direction","Marina approved · yesterday",true],["Shot board","Waiting on Theo · due today",approved],["Motion test","Queued after board approval",false]].map(([title, detail, done], i) => <Button key={String(title)} onClick={() => i === 1 && setApproved(!approved)} className="flex w-full items-center gap-3 rounded-2xl border border-[#d8d6cd] bg-[#fbfaf6] p-4 text-left"><span className={`grid h-9 w-9 place-items-center rounded-full ${done ? "bg-[#c6f34a]" : "border border-[#aaaab0]"}`}>{done ? <Check size={16}/> : <Clock3 size={16}/>}</span><span className="flex-1"><b className="block text-[12px]">{title}</b><small className="mt-1 block text-[10px] text-[#777883]">{done && i === 1 ? "Approved just now" : detail}</small></span><span className={`rounded-full px-2 py-1 text-[9px] font-black ${done ? "bg-[#e6f6b2] text-[#456200]" : "bg-[#ecebf7] text-[#62637a]"}`}>{done ? "Approved" : "Review"}</span></Button>)}</div><Button onClick={() => act("Request sent to reviewers")} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#2946d3] py-3.5 text-[11px] font-black text-paper"><Send size={14}/> Send approval request</Button></>}
  </div>;

  const renderLibrary = () => <div className="px-5 pb-28"><div className="mt-5 rounded-2xl bg-[#d9d7ff] p-4"><p className="text-[10px] font-black tracking-[.16em] text-[#2946d3]">YOUR COLLECTION</p><h2 className="mt-1 text-[31px] font-black leading-none tracking-[-.07em]">Small takes.<br/>Big direction.</h2></div><div className="mt-5 grid grid-cols-2 gap-3">{["Chrome bird","Soft launch","Midnight mark","Green room"].map((x, i) => <Button key={x} onClick={() => i === 0 && setView("campaign")} className="text-left"><Art variant={i} className="aspect-[.84] rounded-2xl"/><p className="mt-2 text-[11px] font-black">{x}</p><p className="text-[9px] text-[#777883]">{i % 2 ? "Image · 61%" : "Linked to Lumen"}</p></Button>)}</div></div>;
  const renderProfile = () => <div className="px-5 pb-28"><div className="mt-7 flex items-center gap-3"><div className="grid h-14 w-14 place-items-center rounded-2xl bg-[#2946d3] text-2xl font-black text-[#c6f34a]">M</div><div><h2 className="text-[25px] font-black tracking-[-.06em]">Mara Vale</h2><p className="text-[11px] text-[#757681]">Independent art director</p></div></div><div className="mt-7 rounded-2xl bg-[#111318] p-5 text-paper"><p className="text-[10px] font-black tracking-[.16em] text-[#c6f34a]">FREE STUDIO</p><div className="mt-2 flex items-end justify-between"><h3 className="text-[25px] font-black tracking-[-.06em]">8 credits left</h3><Button onClick={() => setSheet("upgrade")} className="text-[10px] font-black text-[#c6f34a]">Upgrade <ChevronRight size={12} className="inline"/></Button></div><div className="mt-4 h-1.5 rounded-full bg-[#343744]"><div className="h-full w-4/5 rounded-full bg-[#c6f34a]"/></div></div><div className="mt-4 space-y-2">{["Generation preferences","Export defaults","Notification rhythm"].map(x => <Button key={x} onClick={() => act(`${x} opened`)} className="flex w-full items-center justify-between rounded-xl border border-[#d8d6cd] bg-[#fbfaf6] px-4 py-4 text-left text-[12px] font-bold">{x}<ChevronRight size={16} className="text-[#6c6d79]"/></Button>)}</div></div>;

  return <main className="relative mx-auto h-[844px] w-full max-w-[390px] overflow-hidden bg-[#f4f2ec] font-['DM_Sans'] text-[#111318] shadow-2xl">
    <div className="pointer-events-none absolute inset-0 opacity-40" style={{ backgroundImage: "radial-gradient(#2946d3 0.5px, transparent 0.5px)", backgroundSize: "10px 10px", maskImage: "linear-gradient(to bottom,#000,transparent 35%)" }} />
    <div className="relative h-full overflow-y-auto [scrollbar-width:none]">{view === "create" && <Header title="STUDIO" kicker="RENDER / 01" onSettings={() => setView("profile")}/>}
      {view === "campaign" && <Header title="LUMEN LAUNCH" kicker="CAMPAIGN / 04 SHOTS" onSettings={() => act("Campaign settings opened")}/>}
      {view === "library" && <Header title="LIBRARY" kicker="COLLECTION / 18 ASSETS" onSettings={() => act("Library filters opened")}/>}
      {view === "profile" && <Header title="PROFILE" kicker="ACCOUNT / MARA VALE" onSettings={() => act("Preferences opened")}/>}
      {view === "create" ? renderCreate() : view === "campaign" ? renderCampaign() : view === "library" ? renderLibrary() : renderProfile()}
    </div>
    <nav className="absolute bottom-4 left-4 right-4 flex h-[64px] items-center justify-around rounded-full border border-[#d8d6cd] bg-[#f4f2ec]/95 px-2 shadow-[0_14px_38px_rgba(17,19,24,.18)] backdrop-blur-xl">
      {([[ "create", <WandSparkles size={18}/>, "Make" ], [ "campaign", <Grid2X2 size={18}/>, "Campaign" ], [ "library", <Layers3 size={18}/>, "Library" ], [ "profile", <Settings2 size={18}/>, "Me" ]] as [View, ReactNode, string][]).map(([id, icon, label]) => <Button key={id} onClick={() => setView(id)} className={`flex min-w-[61px] flex-col items-center gap-1 text-[9px] font-black ${view === id ? "text-[#2946d3]" : "text-[#898994]"}`}><span className={`grid h-7 w-8 place-items-center rounded-lg ${view === id ? "bg-[#d9d7ff]" : ""}`}>{icon}</span>{label}</Button>)}
    </nav>
    {sheet && <div className="absolute inset-0 z-20 flex items-end bg-[#111318]/45 p-3" onClick={() => setSheet(null)}><div onClick={e => e.stopPropagation()} className="w-full rounded-[24px] bg-[#f4f2ec] p-5 shadow-2xl"><div className="mx-auto h-1 w-9 rounded-full bg-[#b8b7b0]"/><div className="mt-4 flex items-start justify-between"><div><p className="text-[10px] font-black tracking-[.16em] text-[#2946d3]">{sheet === "upgrade" ? "MORE ROOM / RENDER PLUS" : "NEW BURST / CAMPAIGN"}</p><h3 className="mt-1 text-[27px] font-black leading-none tracking-[-.06em]">{sheet === "upgrade" ? "Keep the good ideas moving." : "Add a fast scene."}</h3></div><Button onClick={() => setSheet(null)}><X size={18}/></Button></div><p className="mt-3 text-[12px] leading-5 text-[#676873]">{sheet === "upgrade" ? "600 monthly credits, priority queue, HD detail, and clean exports without the watermark." : "Start with a written beat, a linked reference, or duplicate Arrival into a new direction."}</p><Button onClick={() => { setSheet(null); act(sheet === "upgrade" ? "Plus preview opened" : "New shot added"); }} className="mt-5 w-full rounded-xl bg-[#c6f34a] py-3.5 text-[11px] font-black text-[#111318]">{sheet === "upgrade" ? "Explore Plus / $16 month" : "Create shot"}</Button></div></div>}
    {notice && <div className="absolute bottom-[94px] left-1/2 z-30 -translate-x-1/2 rounded-full bg-[#111318] px-4 py-2.5 text-[10px] font-black text-[#c6f34a] shadow-xl">{notice}</div>}
  </main>;
}

export default ElectricEditorial;