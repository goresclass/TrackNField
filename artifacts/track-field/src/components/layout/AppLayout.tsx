import { Link, useLocation } from "wouter";
import { ReactNode, useEffect } from "react";
import { Users, Activity, Layers, ListOrdered, Trophy, Import as ImportIcon, Settings as SettingsIcon, LayoutDashboard, Menu, ChevronLeft, Award, Medal } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";

const quickLinks = [
  { href: "/heats", label: "Heats", icon: ListOrdered },
  { href: "/results", label: "Results", icon: Trophy },
  { href: "/finals", label: "Finals", icon: Medal },
  { href: "/import", label: "Import", icon: ImportIcon },
];

const navItems = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/students", label: "Students", icon: Users },
  { href: "/events", label: "Events", icon: Activity },
  { href: "/assignments", label: "Assignments", icon: Layers },
  { href: "/heats", label: "Heats", icon: ListOrdered },
  { href: "/results", label: "Results", icon: Trophy },
  { href: "/rankings", label: "Rankings", icon: Award },
  { href: "/finals", label: "Finals", icon: Medal },
  { href: "/import", label: "Import", icon: ImportIcon },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

function NavLinks({ onClick }: { onClick?: () => void }) {
  const [location] = useLocation();
  return (
    <div className="flex flex-col gap-1 p-4">
      <div className="mb-4 px-2">
        <h1 className="text-xl font-black tracking-tight text-primary flex items-center gap-2 uppercase">
          <Activity size={24} /> TRACK & FIELD
        </h1>
      </div>
      {navItems.map((item) => {
        const active = location === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onClick}
            className={`flex items-center gap-3 px-4 py-3 rounded-md font-medium transition-colors ${
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            }`}
          >
            <item.icon size={20} />
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}

export function AppLayout({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [history, setHistory] = useState<string[]>([]);

  useEffect(() => {
    document.documentElement.classList.add("dark");
  }, []);

  useEffect(() => {
    setHistory(prev => {
      if (prev[prev.length - 1] === location) return prev;
      return [...prev, location];
    });
  }, [location]);

  const canGoBack = history.length > 1;
  const currentPageLabel = navItems.find(n => n.href === location)?.label ?? "Track & Field";

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <div className="hidden md:flex flex-col w-64 bg-card border-r border-border shrink-0">
        <NavLinks />
      </div>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="flex items-center gap-2 px-4 py-3 border-b border-border bg-card shrink-0">
          {canGoBack && (
            <Button
              variant="ghost"
              size="sm"
              className="font-bold uppercase text-muted-foreground hover:text-foreground gap-1.5 -ml-2 shrink-0"
              onClick={() => {
                setHistory(prev => {
                  const next = prev.slice(0, -1);
                  const target = next[next.length - 1] ?? "/";
                  window.history.back();
                  return next;
                });
              }}
              data-testid="button-back"
            >
              <ChevronLeft size={16} />
              Back
            </Button>
          )}

          <div className="flex-1 flex items-center justify-between md:hidden">
            <h1 className="text-base font-black tracking-tight text-primary uppercase truncate">
              {currentPageLabel}
            </h1>
            <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon">
                  <Menu />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-64 p-0 bg-card border-border">
                <NavLinks onClick={() => setIsMobileMenuOpen(false)} />
              </SheetContent>
            </Sheet>
          </div>

          {!canGoBack && (
            <div className="hidden md:block text-sm font-bold text-muted-foreground uppercase tracking-wide">
              {currentPageLabel}
            </div>
          )}

          <div className="ml-auto flex items-center gap-1.5">
            {quickLinks.map(({ href, label, icon: Icon }) => {
              const active = location === href;
              return (
                <Link key={href} href={href}>
                  <div
                    title={label}
                    className={`flex flex-col items-center justify-center w-12 h-12 rounded-md border transition-colors cursor-pointer gap-0.5 ${
                      active
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-secondary border-border text-muted-foreground hover:text-foreground hover:border-primary/50"
                    }`}
                  >
                    <Icon size={16} />
                    <span className="text-[9px] font-black uppercase leading-none">{label}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 md:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
