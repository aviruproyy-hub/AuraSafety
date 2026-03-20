import { Link } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Shield } from 'lucide-react';

export default function Login() {
    return (
        <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-background selection:bg-cyan-500/30">

            {/* Background glow */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-cyan-500/10 blur-[100px] rounded-full pointer-events-none" />

            <Link to="/" className="flex items-center gap-2 mb-8 group relative z-10">
                <div className="bg-primary/20 p-2 rounded-xl border border-cyan-500/20 shadow-[0_0_15px_rgba(34,211,238,0.15)]">
                    <Shield className="w-5 h-5 text-cyan-400" />
                </div>
                <span className="font-bold text-xl tracking-tight text-white">
                    Aura<span className="text-cyan-400">Safety</span>
                </span>
            </Link>

            <Card className="w-full max-w-md bg-card/40 backdrop-blur-xl border-border/50 shadow-2xl relative z-10">
                <CardHeader className="space-y-1">
                    <CardTitle className="text-2xl font-bold text-center">Welcome back</CardTitle>
                    <CardDescription className="text-center">
                        Enter your email and password to access your dashboard
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="space-y-2">
                        <label className="text-sm font-medium text-slate-300" htmlFor="email">Email</label>
                        <Input id="email" type="email" placeholder="driver@example.com" className="bg-background/50 border-border/50 focus-visible:ring-cyan-500" />
                    </div>
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <label className="text-sm font-medium text-slate-300" htmlFor="password">Password</label>
                            <a href="#" className="text-xs text-cyan-400 hover:text-cyan-300">Forgot password?</a>
                        </div>
                        <Input id="password" type="password" className="bg-background/50 border-border/50 focus-visible:ring-cyan-500" />
                    </div>
                    <Link to="/dashboard" className="block w-full pt-4">
                        <Button className="w-full bg-cyan-500 hover:bg-cyan-400 text-slate-900 font-bold shadow-[0_0_15px_rgba(34,211,238,0.2)] transition-all">
                            Sign In
                        </Button>
                    </Link>
                </CardContent>
                <CardFooter className="flex flex-col space-y-4 text-center text-sm text-slate-400 border-t border-border/50 pt-6">
                    <p>
                        Don't have an account?{' '}
                        <Link to="/register" className="text-cyan-400 hover:text-cyan-300 font-medium">
                            Sign up
                        </Link>
                    </p>
                </CardFooter>
            </Card>

        </div>
    );
}
