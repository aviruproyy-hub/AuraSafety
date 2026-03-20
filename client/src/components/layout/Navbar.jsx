import { Link } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export default function Navbar() {
    return (
        <nav className="flex items-center justify-between p-4 sticky top-0 z-50 bg-background/80 backdrop-blur-lg border-b border-border">
            <Link to="/dashboard" className="flex items-center gap-2 group">
                <div className="bg-primary/20 p-2 rounded-xl group-hover:bg-primary/30 transition-colors">
                    <ShieldAlert className="w-5 h-5 text-cyan-400" />
                </div>
                <span className="font-bold text-lg hidden sm:block">
                    <span className="text-white">Aura</span>
                    <span className="text-cyan-400">Safety</span>
                </span>
            </Link>

            <div className="flex items-center gap-4">
                {/* Connection Status Badge could go here */}
                <Link to="/profile">
                    <Avatar className="h-9 w-9 border border-border cursor-pointer hover:ring-2 hover:ring-cyan-500/50 transition-all">
                        <AvatarImage src="" />
                        <AvatarFallback className="bg-primary/10 text-cyan-400">US</AvatarFallback>
                    </Avatar>
                </Link>
            </div>
        </nav>
    );
}
