import { Link, useLocation } from "wouter";
import { ReactNode, useEffect } from "react";
import { Users, Activity, Layers, ListOrdered, Trophy, Import as ImportIcon, Settings as SettingsIcon, LayoutDashboard, Menu, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";

export function AppLayout({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    // Add dark mode manually for default dark theme setup if not there
    document.documentElement.classList.add("dark");
  }, []);

  const navItems = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard },
    { href: "/students", label: "Students", icon: Users },
    { href: "/events", label: "Events", icon: Activity },
    { href: "/assignments", label: "Assignments", icon: Layers },
    { href: "/heats", label: "Heats & Flights", icon: ListOrdered },
    { href: "/results", label: "Results", icon: Trophy },
    { href: "/rankings", label: "Rankings", icon: Trophy },
    { href: "/import", label: "Import", icon: ImportIcon },
    { href: "/settings", label: "Settings", icon: SettingsIcon },
  ];

  const NavLinks = ({ onClick }: { onClick?: () => void }) => (
    <div className="flex flex-col gap-2 p-4">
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

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <div className="hidden md:flex flex-col w-64 bg-card border-r border-border shrink-0">
        <NavLinks />
      </div>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="md:hidden flex items-center justify-between p-4 border-b border-border bg-card shrink-0">
          <h1 className="text-lg font-black tracking-tight text-primary uppercase">Track & Field</h1>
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
        </header>
        
        <main className="flex-1 overflow-y-auto p-4 md:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
