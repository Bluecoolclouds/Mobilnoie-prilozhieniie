import * as React from "react"
import { useClerk } from "@clerk/react"
import { useIsFetching, useQueryClient } from "@tanstack/react-query"
import { Link, useLocation } from "wouter"
import { 
  LayoutDashboard, 
  Users, 
  Image as ImageIcon, 
  FolderGit2, 
  Coins, 
  Activity, 
  LogOut,
  Layers,
  RefreshCw,
  Cpu,
  BarChart4,
  Film
} from "lucide-react"

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/users", label: "Users", icon: Users },
  { href: "/generations", label: "Generations", icon: Layers },
  { href: "/assets", label: "Assets", icon: ImageIcon },
  { href: "/projects", label: "Projects", icon: FolderGit2 },
  { href: "/video-templates", label: "Video Templates", icon: Film },
  { href: "/credits", label: "Credits", icon: Coins },
  { href: "/activity", label: "Activity", icon: Activity },
  { href: "/ai-models", label: "AI Models", icon: Cpu },
  { href: "/ai-costs", label: "AI Costs", icon: BarChart4 },
  { href: "/ai-tokens", label: "AI Tokens", icon: BarChart4 },
]

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation()
  const { signOut } = useClerk()
  const queryClient = useQueryClient()
  const isRefreshing = useIsFetching() > 0

  return (
    <div className="flex min-h-[100dvh] w-full bg-background">
      {/* Sidebar */}
      <aside className="w-64 flex-shrink-0 border-r bg-sidebar text-sidebar-foreground flex flex-col hidden md:flex">
        <div className="h-16 flex items-center px-6 border-b border-sidebar-border/50">
          <div className="flex items-center gap-2 font-bold text-lg text-sidebar-primary">
            <div className="w-8 h-8 rounded bg-sidebar-primary flex items-center justify-center text-sidebar-primary-foreground">
              M
            </div>
            Meduha Admin
          </div>
        </div>
        
        <nav className="flex-1 py-6 px-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href))
            return (
              <Link 
                key={item.href} 
                href={item.href}
                data-testid={`link-navigation-${item.href === "/" ? "overview" : item.href.slice(1)}`}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-md transition-colors text-sm font-medium ${
                  isActive 
                    ? "bg-sidebar-accent text-sidebar-accent-foreground" 
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
                }`}
              >
                <item.icon className="w-4 h-4" />
                {item.label}
              </Link>
            )
          })}
        </nav>
        
        <div className="p-4 border-t border-sidebar-border/50 space-y-1">
          <button type="button" data-testid="button-refresh-console" onClick={() => queryClient.invalidateQueries()} disabled={isRefreshing} className="w-full flex items-center gap-3 px-3 py-2 rounded-md transition-colors text-sm font-medium text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground disabled:opacity-50">
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`} />
            Обновить данные
          </button>
          <button type="button" data-testid="button-sign-out" onClick={() => signOut()} className="w-full flex items-center gap-3 px-3 py-2 rounded-md transition-colors text-sm font-medium text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground">
            <LogOut className="w-4 h-4" />
            Выйти
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0">
        <header className="h-16 flex items-center justify-between px-8 border-b bg-card md:hidden">
          <div className="font-bold text-lg text-primary">Meduha</div>
          {/* Mobile menu toggle could go here */}
        </header>
        <div className="flex-1 overflow-auto p-8">
          <div className="max-w-7xl mx-auto">
            {children}
          </div>
        </div>
      </main>
    </div>
  )
}
