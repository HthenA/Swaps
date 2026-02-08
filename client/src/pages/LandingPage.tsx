import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import heroImage from "../assets/images/hero-bg.png";
import { Layers, Users, Bot, Zap } from "lucide-react";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <nav className="fixed top-0 left-0 right-0 z-50 backdrop-blur-md bg-background/80 border-b border-border">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2">
            <Layers className="w-6 h-6 text-primary" />
            <span className="text-xl font-black tracking-tight">OverWord</span>
          </div>
          <Button asChild data-testid="button-login-nav">
            <a href="/api/login">Log In</a>
          </Button>
        </div>
      </nav>

      <section className="relative pt-20 flex-1">
        <div className="relative w-full overflow-hidden" style={{ minHeight: "480px" }}>
          <img
            src={heroImage}
            alt=""
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/50 to-background" />
          <div className="relative z-10 max-w-3xl mx-auto px-4 py-16 sm:py-24 text-center">
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white mb-4 font-serif">
              Play Over. Change Words. Win.
            </h1>
            <p className="text-base sm:text-lg text-white/80 max-w-xl mx-auto mb-8">
              OverWord is a word game where you can place letters over existing tiles to transform words.
              Turn BREAD into DREAD, extend BLEED into BLEEDER, and outscore your opponent.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Button asChild size="lg" data-testid="button-login-hero">
                <a href="/api/login">Get Started</a>
              </Button>
            </div>
            <p className="text-xs text-white/50 mt-4">Free to play. No credit card required.</p>
          </div>
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-4 py-12 sm:py-16">
        <h2 className="text-2xl sm:text-3xl font-bold text-center mb-8 text-foreground">How It Works</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="p-6 flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
              <Zap className="w-6 h-6 text-primary" />
            </div>
            <h3 className="font-bold text-foreground">Play Over Tiles</h3>
            <p className="text-sm text-muted-foreground">
              Place new letters on top of existing ones to transform words and score bonus points.
            </p>
          </Card>
          <Card className="p-6 flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
              <Users className="w-6 h-6 text-primary" />
            </div>
            <h3 className="font-bold text-foreground">Play Online</h3>
            <p className="text-sm text-muted-foreground">
              Challenge friends with a link or get matched with a random opponent.
            </p>
          </Card>
          <Card className="p-6 flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
              <Bot className="w-6 h-6 text-primary" />
            </div>
            <h3 className="font-bold text-foreground">Practice vs AI</h3>
            <p className="text-sm text-muted-foreground">
              Sharpen your skills against the computer with three difficulty levels.
            </p>
          </Card>
        </div>
      </section>

      <footer className="border-t border-border py-6 text-center text-xs text-muted-foreground">
        OverWord &mdash; Built with Replit
      </footer>
    </div>
  );
}
