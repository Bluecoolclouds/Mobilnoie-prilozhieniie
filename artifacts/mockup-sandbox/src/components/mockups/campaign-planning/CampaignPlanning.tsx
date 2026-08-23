import { useState } from "react";
import {
  Bell, Check, ChevronDown, ChevronLeft, ChevronRight, Clapperboard,
  Clock3, Copy, Ellipsis, FileText, GripVertical, Image, LayoutGrid,
  MoreHorizontal, Palette, Play, Plus, Send, Sparkles, Users, X,
} from "lucide-react";

type BoardTab = "Shots" | "Mood" | "Approvals";

const scenes = [
  { id: "01", title: "Arrival", detail: "0:00 — 0:04", tone: "from-[#d9714e] via-[#48314c] to-[#161d2e]", note: "Open on warmth, let the city arrive." },
  { id: "02", title: "The turn", detail: "0:04 — 0:08", tone: "from-[#d5b386] via-[#5e7259] to-[#1c2a2f]", note: "The product enters without posing." },
  { id: "03", title: "Orbit", detail: "0:08 — 0:12", tone: "from-[#1d3142] via-[#38627a] to-[#d87656]", note: "Keep the camera curious." },
  { id: "04", title: "Afterglow", detail: "0:12 — 0:15", tone: "from-[#e69b72] via-[#9c4e45] to-[#35283b]", note: "Land on the quietest frame." },
];

function ShotArt({ tone, className = "" }: { tone: string; className?: string }) {
  return (
    <div className={`relative overflow-hidden bg-gradient-to-br ${tone} ${className}`}>
      <div className="absolute -right-5 -top-7 h-24 w-24 rounded-full border-[15px] border-[#f9dcb4]/70" />
      <div className="absolute bottom-[-22px] left-[42%] h-24 w-14 -rotate-[18deg] rounded-t-full bg-[#141a26]/75" />
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#160f13]/70 to-transparent" />
    </div>
  );
}

export function CampaignPlanning() {
  const [tab, setTab] = useState<BoardTab>("Shots");
  const [selected, setSelected] = useState(0);
  const [approved, setApproved] = useState(false);
  const [sheet, setSheet] = useState<"share" | "add" | null>(null);
  const [notice, setNotice] = useState("");
  const active = scenes[selected];
  const action = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 1800);
  };

  return (
    <main className="relative mx-auto min-h-[844px] w-full max-w-[390px] overflow-hidden bg-[#171213] font-['Space_Grotesk'] text-[#f8eee1] shadow-2xl">
      <div className="pointer-events-none absolute inset-0 opacity-40" style={{ backgroundImage: "radial-gradient(#f0c887 0.55px, transparent 0.55px)", backgroundSize: "6px 6px", maskImage: "linear-gradient(#000,transparent 70%)" }} />

      <header className="relative flex items-center justify-between px-5 pt-5">
        <button onClick={() => action("Back to projects")} className="grid h-9 w-9 place-items-center rounded-full border border-[#524139] bg-[#251c1b] active:scale-95"><ChevronLeft size={19} /></button>
        <div className="text-center">
          <p className="text-[9px] font-bold tracking-[0.2em] text-[#cf9b65]">CAMPAIGN WORKSPACE</p>
          <button onClick={() => action("Campaign selector opened")} className="mt-0.5 flex items-center gap-1 text-[13px] font-semibold">Lumen / The long way <ChevronDown size={13} /></button>
        </div>
        <button onClick={() => action("3 project notifications")} className="relative grid h-9 w-9 place-items-center rounded-full border border-[#524139] bg-[#251c1b] active:scale-95"><Bell size={16}/><span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#e38b55]" /></button>
      </header>

      <section className="relative px-5 pt-6">
        <div className="flex items-end justify-between">
          <div><p className="text-[10px] font-bold tracking-[.17em] text-[#a98c7c]">15 SECOND FILM</p><h1 className="mt-1 font-['Instrument_Serif'] text-[37px] leading-none">The long way home.</h1></div>
          <button onClick={() => action("Campaign menu opened")} className="mb-1 text-[#c6ab99]"><MoreHorizontal size={21}/></button>
        </div>
        <div className="mt-5 flex gap-2 overflow-hidden">
          {(["Shots", "Mood", "Approvals"] as BoardTab[]).map((item) => (
            <button key={item} onClick={() => setTab(item)} className={`rounded-full px-4 py-2 text-[11px] font-bold transition ${tab === item ? "bg-[#f0b765] text-[#281912]" : "border border-[#4d3932] bg-[#251b19] text-[#cbb4a1]"}`}>{item}{item === "Approvals" && <span className="ml-1.5 rounded-full bg-[#8e4635] px-1.5 py-0.5 text-[9px] text-[#ffe5ca]">2</span>}</button>
          ))}
        </div>
      </section>

      {tab === "Shots" && <section className="relative px-5 pb-28 pt-5">
        <div className="flex items-center justify-between"><p className="text-[10px] font-bold tracking-[.18em] text-[#b9967e]">SHOT BOARD · 4 CARDS</p><button onClick={() => setSheet("add")} className="flex items-center gap-1 text-[11px] font-bold text-[#efb765]"><Plus size={14}/> Add shot</button></div>
        <div className="mt-3 flex gap-3 overflow-x-auto pb-1 pr-5 [scrollbar-width:none]">
          {scenes.map((scene, index) => <button key={scene.id} onClick={() => setSelected(index)} className={`w-[115px] shrink-0 text-left ${selected === index ? "" : "opacity-65"}`}>
            <ShotArt tone={scene.tone} className={`h-[146px] rounded-[18px] ${selected === index ? "ring-2 ring-[#f1b865] ring-offset-2 ring-offset-[#171213]" : ""}`} />
            <div className="mt-2 flex items-center gap-1.5"><span className="text-[10px] font-bold text-[#eeb45f]">{scene.id}</span><span className="truncate text-[11px] font-semibold">{scene.title}</span></div>
          </button>)}
        </div>

        <article className="mt-5 overflow-hidden rounded-[22px] border border-[#594239] bg-[#251b19]">
          <div className="flex gap-3 p-3">
            <ShotArt tone={active.tone} className="h-[95px] w-[86px] shrink-0 rounded-[15px]" />
            <div className="min-w-0 flex-1"><div className="flex items-start justify-between"><div><p className="text-[10px] font-bold tracking-[.16em] text-[#e6ad60]">SCENE {active.id}</p><h2 className="mt-1 font-['Instrument_Serif'] text-[25px] leading-none">{active.title}</h2></div><button onClick={() => action("Scene options opened")} className="text-[#c5a994]"><Ellipsis size={18}/></button></div><p className="mt-2 text-[10px] text-[#bca293]">{active.detail} · 9:16 · CINEMA 35</p><button onClick={() => action("Preview loading")} className="mt-2 flex items-center gap-1.5 text-[11px] font-bold text-[#f4c87c]"><Play size={12} fill="currentColor"/> Preview motion</button></div>
          </div>
          <div className="border-t border-[#4b3730] px-4 py-3"><p className="text-[12px] leading-5 text-[#dbc7b5]">“{active.note}”</p><div className="mt-3 flex gap-2"><button onClick={() => action("Prompt copied")} className="flex items-center gap-1.5 rounded-lg bg-[#342722] px-3 py-2 text-[10px] font-bold text-[#d5bda8]"><Copy size={12}/> Copy prompt</button><button onClick={() => action("Shot editor opened")} className="rounded-lg bg-[#e7a860] px-3 py-2 text-[10px] font-bold text-[#2e1c16]">Edit shot</button></div></div>
        </article>

        <div className="mt-5 rounded-[20px] bg-[#2b3c3f] p-4" style={{ backgroundImage: "linear-gradient(125deg, #284044, #29343a 55%, #5a3d35)" }}>
          <div className="flex items-center justify-between"><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-xl bg-[#f1b866] text-[#261914]"><Sparkles size={15}/></span><div><p className="text-[11px] font-bold">AI continuity check</p><p className="text-[10px] text-[#d2c2ae]">Wardrobe and color are holding.</p></div></div><span className="text-[11px] font-bold text-[#f6ca7d]">92%</span></div><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#152529]"><div className="h-full w-[92%] rounded-full bg-[#f1b866]"/></div></div>
      </section>}

      {tab === "Mood" && <section className="relative px-5 pb-28 pt-5">
        <div className="flex items-center justify-between"><div><p className="text-[10px] font-bold tracking-[.18em] text-[#b9967e]">VISUAL NORTH STAR</p><h2 className="mt-1 font-['Instrument_Serif'] text-[29px]">Quiet warmth, moving air.</h2></div><button onClick={() => setSheet("add")} className="grid h-9 w-9 place-items-center rounded-full bg-[#efb765] text-[#291b15]"><Plus size={18}/></button></div>
        <div className="mt-5 grid grid-cols-2 gap-3"><ShotArt tone="from-[#bc704e] via-[#20323c] to-[#101827]" className="h-[173px] rounded-[20px]" /><ShotArt tone="from-[#e7bb83] via-[#76554a] to-[#2c2438]" className="mt-7 h-[142px] rounded-[20px]" /><ShotArt tone="from-[#304b56] via-[#83906c] to-[#e1b171]" className="h-[128px] rounded-[20px]" /><ShotArt tone="from-[#bf5d4b] via-[#5e3d4b] to-[#172838]" className="-mt-7 h-[172px] rounded-[20px]" /></div>
        <div className="mt-5 rounded-[20px] border border-[#554039] bg-[#251b19] p-4"><div className="flex items-center gap-2 text-[#efb765]"><Palette size={15}/><p className="text-[10px] font-bold tracking-[.15em]">PALETTE NOTES</p></div><p className="mt-2 text-[13px] leading-5 text-[#d8c2b0]">Saffron tungsten. Petrol shadows. Skin stays unhurried and true.</p></div>
      </section>}

      {tab === "Approvals" && <section className="relative px-5 pb-28 pt-5">
        <p className="text-[10px] font-bold tracking-[.18em] text-[#b9967e]">RELEASE MILESTONES</p><h2 className="mt-1 font-['Instrument_Serif'] text-[31px]">Waiting on two calls.</h2>
        <div className="mt-5 space-y-3">{[
          ["Mood direction", "Approved by Marina", "Approved", true],
          ["Shot board", "Due today · 2 reviewers", "Reviewing", false],
          ["Motion test", "Starts after shot board", "Queued", false],
        ].map(([title, detail, state, done], index) => <button key={String(title)} onClick={() => index === 1 && setApproved(!approved)} className="flex w-full items-center gap-3 rounded-[18px] border border-[#513b34] bg-[#251b19] p-4 text-left active:scale-[.99]"><span className={`grid h-9 w-9 place-items-center rounded-full ${done || (index === 1 && approved) ? "bg-[#e7af61] text-[#2b1c16]" : "border border-[#846350] text-[#c4a894]"}`}>{done || (index === 1 && approved) ? <Check size={16}/> : <Clock3 size={16}/>}</span><span className="flex-1"><span className="block text-[13px] font-bold">{title}</span><span className="mt-1 block text-[10px] text-[#bda291]">{index === 1 && approved ? "Approved just now" : detail}</span></span><span className={`rounded-full px-2 py-1 text-[9px] font-bold ${done || (index === 1 && approved) ? "bg-[#3e4538] text-[#d8e0bc]" : "bg-[#493129] text-[#efb67a]"}`}>{index === 1 && approved ? "Approved" : state}</span><ChevronRight size={15} className="text-[#a88877]"/></button>)}</div>
        <button onClick={() => setSheet("share")} className="mt-5 flex w-full items-center justify-center gap-2 rounded-[15px] bg-[#efb765] py-3.5 text-[12px] font-bold text-[#2c1c15]"><Send size={14}/> Send approval request</button>
      </section>}

      <nav className="absolute bottom-0 left-0 right-0 flex h-[70px] items-center justify-around border-t border-[#4b3730] bg-[#1d1514]/95 px-3 backdrop-blur"><button onClick={() => action("Projects opened")} className="flex flex-col items-center gap-1 text-[9px] text-[#ae9484]"><LayoutGrid size={18}/>Projects</button><button onClick={() => setTab("Shots")} className="flex flex-col items-center gap-1 text-[9px] text-[#efb765]"><Clapperboard size={18}/>Campaign</button><button onClick={() => setSheet("add")} className="grid h-10 w-10 place-items-center rounded-2xl bg-[#efb765] text-[#2b1b15]"><Plus size={21}/></button><button onClick={() => setTab("Mood")} className="flex flex-col items-center gap-1 text-[9px] text-[#ae9484]"><Image size={18}/>Assets</button><button onClick={() => setTab("Approvals")} className="flex flex-col items-center gap-1 text-[9px] text-[#ae9484]"><Users size={18}/>Team</button></nav>

      {sheet && <div className="absolute inset-0 z-20 flex items-end bg-[#0d0909]/55 p-3" onClick={() => setSheet(null)}><div onClick={(e) => e.stopPropagation()} className="w-full rounded-[25px] border border-[#60453a] bg-[#30231e] p-5 shadow-2xl"><div className="mx-auto h-1 w-9 rounded-full bg-[#957463]"/><div className="mt-4 flex items-start justify-between"><div><p className="text-[10px] font-bold tracking-[.15em] text-[#e7ad60]">{sheet === "add" ? "NEW TO THE BOARD" : "READY FOR REVIEW"}</p><h3 className="mt-1 font-['Instrument_Serif'] text-[27px]">{sheet === "add" ? "Add a fresh scene." : "Share the cut."}</h3></div><button onClick={() => setSheet(null)}><X size={18}/></button></div><p className="mt-2 text-[12px] leading-5 text-[#cfb7a4]">{sheet === "add" ? "Start from a written beat, reference frame, or duplicate an existing shot." : "Marina and Theo will receive the board with a focused note."}</p><button onClick={() => { setSheet(null); action(sheet === "add" ? "New shot created" : "Approval request sent"); }} className="mt-5 w-full rounded-xl bg-[#efb765] py-3 text-[12px] font-bold text-[#2d1c15]">{sheet === "add" ? "Create shot" : "Send to reviewers"}</button></div></div>}
      {notice && <div className="absolute bottom-[84px] left-1/2 z-30 -translate-x-1/2 rounded-full bg-[#f8e5c5] px-4 py-2 text-[11px] font-bold text-[#38231b] shadow-xl">{notice}</div>}
    </main>
  );
}

export default CampaignPlanning;