import { Link } from 'react-router-dom';
import { Shield, Activity, BellRing, Smartphone, ArrowRight, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function Landing() {
    return (
        <div className="min-h-screen bg-background text-foreground flex flex-col font-sans selection:bg-cyan-500/30">

            {/* Top Navbar */}
            <nav className="flex items-center justify-between p-6 max-w-7xl mx-auto w-full z-50">
                <div className="flex items-center gap-2 group cursor-default">
                    <div className="bg-primary/20 p-2.5 rounded-xl border border-cyan-500/20 group-hover:bg-primary/30 transition-all shadow-[0_0_15px_rgba(34,211,238,0.15)] group-hover:shadow-[0_0_20px_rgba(34,211,238,0.25)]">
                        <Shield className="w-6 h-6 text-cyan-400" />
                    </div>
                    <span className="font-bold text-2xl tracking-tight">
                        <span className="text-white">Aura</span>
                        <span className="text-cyan-400">Safety</span>
                    </span>
                </div>
                <div className="flex items-center gap-4">
                    <Link to="/login">
                        <Button variant="ghost" className="text-muted-foreground hover:text-white">Login</Button>
                    </Link>
                    <Link to="/register">
                        <Button className="bg-cyan-500 hover:bg-cyan-400 text-slate-900 border border-cyan-400/50 shadow-[0_0_15px_rgba(34,211,238,0.2)] rounded-full px-6 transition-all duration-300">
                            Get Started
                        </Button>
                    </Link>
                </div>
            </nav>

            {/* Hero Section */}
            <main className="flex-1 flex flex-col items-center justify-center p-6 text-center relative overflow-hidden">

                {/* Background glow effects */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-cyan-500/10 blur-[120px] rounded-full pointer-events-none" />
                <div className="absolute top-1/4 right-1/4 w-[400px] h-[400px] bg-purple-500/10 blur-[100px] rounded-full pointer-events-none" />

                <div className="max-w-4xl mx-auto relative z-10 space-y-8 animate-in fade-in slide-in-from-bottom-8 duration-1000">
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-sm font-medium mb-4">
                        <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-500"></span>
                        </span>
                        Next-Gen AI Driver Protection
                    </div>

                    <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-br from-white via-slate-200 to-slate-500 drop-shadow-sm leading-tight pb-2">
                        Stay Awake.<br />Stay Alive.
                    </h1>

                    <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto font-light leading-relaxed">
                        Turn your smartphone into an advanced AI copilot. We monitor drowsiness in real-time and detect crashes with military-grade precision to keep you safe on every journey.
                    </p>

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
                        <Link to="/register">
                            <Button size="lg" className="h-14 px-8 text-base bg-cyan-500 hover:bg-cyan-400 text-slate-900 rounded-full shadow-[0_0_20px_rgba(34,211,238,0.3)] hover:shadow-[0_0_30px_rgba(34,211,238,0.5)] transition-all duration-300 gap-2 font-semibold">
                                Start Monitoring <ArrowRight className="w-5 h-5" />
                            </Button>
                        </Link>
                        <Link to="/login">
                            <Button size="lg" variant="outline" className="h-14 px-8 text-base rounded-full border-slate-700 hover:bg-slate-800 transition-colors">
                                View Dashboard
                            </Button>
                        </Link>
                    </div>
                </div>

                {/* Feature Grid */}
                <div className="w-full max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-6 mt-32 relative z-10 px-4">
                    <FeatureCard
                        icon={<Video className="w-8 h-8 text-cyan-400" />}
                        title="Real-Time AI Vision"
                        desc="Computer vision instantly analyzes eye aspect ratio and head pose to detect micro-sleeps before they happen."
                    />
                    <FeatureCard
                        icon={<Activity className="w-8 h-8 text-purple-400" />}
                        title="G-Force Crash Detection"
                        desc="Multi-sensor fusion reads accelerometer and gyroscope spikes to instantly identify collisions and rollovers."
                    />
                    <FeatureCard
                        icon={<BellRing className="w-8 h-8 text-rose-400" />}
                        title="Automated SOS"
                        desc="If a crash is detected, emergency contacts receive SMS, Email, and live GPS map links immediately."
                    />
                </div>
            </main>

            {/* Footer */}
            <footer className="border-t border-border mt-auto py-8 text-center text-muted-foreground text-sm">
                <p>© 2026 AuraSafety. All rights reserved.</p>
            </footer>
        </div>
    );
}

function FeatureCard({ icon, title, desc }) {
    return (
        <div className="bg-card/40 backdrop-blur-xl border border-border/50 rounded-3xl p-8 text-left hover:bg-card/60 transition-colors group">
            <div className="bg-background/50 w-16 h-16 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300 border border-border/50 shadow-inner">
                {icon}
            </div>
            <h3 className="text-xl font-semibold mb-3 text-slate-100">{title}</h3>
            <p className="text-muted-foreground leading-relaxed">{desc}</p>
        </div>
    );
}
