import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Menu, Moon, Sun, X, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PRODUCT_LINKS } from "@/lib/product-links";
export function SiteHeader() {
  const [dark, setDark] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
    const media = matchMedia("(prefers-color-scheme: dark)");
    const sync = (event: MediaQueryListEvent) => {
      try {
        if (localStorage.getItem("noslop-theme")) return;
      } catch {}
      document.documentElement.classList.toggle("dark", event.matches);
      setDark(event.matches);
    };
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("noslop-theme", next ? "dark" : "light");
    } catch {}
  }
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-sm">
      <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-3 px-5 sm:px-8">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-2 font-display text-xl font-bold"
        >
          <span className="h-2.5 w-2.5 rounded-full bg-signal" />
          NoSlop
        </Link>
        <div className="flex items-center gap-2">
          <nav aria-label="Primary" className="hidden items-center gap-5 xl:flex">
            <a href="/#how-it-works" className="nav-link">
              How it works
            </a>
            <a href="/#research" className="nav-link">
              Research & experiments
            </a>
            <a href="/#get-the-skill" className="nav-link">
              Get the skill
            </a>
            <Link to="/start" className="nav-link text-signal">
              Set up your brand
            </Link>
            <a
              href={PRODUCT_LINKS.github}
              target="_blank"
              rel="noopener noreferrer"
              className="nav-link"
            >
              GitHub <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </nav>
          <Button
            variant="ghost"
            size="icon"
            className="h-11 w-11"
            onClick={toggle}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            title={dark ? "Switch to light mode" : "Switch to dark mode"}
          >
            {dark ? <Sun /> : <Moon />}
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-11 w-11 xl:hidden"
            onClick={() => setOpen(!open)}
            aria-label={open ? "Close navigation" : "Open navigation"}
            aria-expanded={open}
            aria-controls="mobile-navigation"
          >
            {open ? <X /> : <Menu />}
          </Button>
        </div>
        {open && (
          <nav
            id="mobile-navigation"
            aria-label="Mobile"
            className="grid w-full gap-1 border-t border-border pb-4 xl:hidden"
            onClick={() => setOpen(false)}
          >
            <a href="/#how-it-works" className="nav-link">
              How it works
            </a>
            <a href="/#research" className="nav-link">
              Research & experiments
            </a>
            <a href="/#get-the-skill" className="nav-link">
              Get the skill
            </a>
            <Link to="/start" className="nav-link text-signal">
              Set up your brand
            </Link>
            <a
              href={PRODUCT_LINKS.github}
              target="_blank"
              rel="noopener noreferrer"
              className="nav-link"
            >
              GitHub <ArrowUpRight className="h-4 w-4" />
            </a>
          </nav>
        )}
      </div>
    </header>
  );
}
