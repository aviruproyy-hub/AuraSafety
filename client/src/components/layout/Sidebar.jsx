import { NavLink, useLocation } from "react-router-dom";
import {
    LayoutDashboard,
    Video,
    Map,
    AlertTriangle,
    UserCircle,
    Settings,
    LogOut
} from "lucide-react";

export default function Sidebar({ mobile = false, className = "" }) {
    const location = useLocation();

    const links = [
        { name: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
        { name: "Monitor", path: "/monitor", icon: Video },
        { name: "Trips", path: "/trips", icon: Map },
        { name: "Crashes", path: "/crashes", icon: AlertTriangle },
        { name: "Profile", path: "/profile", icon: UserCircle },
        { name: "Settings", path: "/settings", icon: Settings },
    ];

    if (mobile) {
        return (
            <div className="flex justify-around items-center p-3">
                {links.slice(0, 4).map((link) => {
                    const Icon = link.icon;
                    const isActive = location.pathname === link.path;
                    return (
                        <NavLink
                            key={link.name}
                            to={link.path}
                            className={`flex flex-col items-center gap-1 p-2 rounded-xl transition-colors ${isActive ? "text-cyan-400" : "text-muted-foreground hover:text-foreground"
                                }`}
                        >
                            <Icon className="w-6 h-6" />
                            <span className="text-[10px] font-medium">{link.name}</span>
                        </NavLink>
                    );
                })}
            </div>
        );
    }

    return (
        <div className={`p-4 flex flex-col pt-8 bg-card/10 ${className}`}>
            <div className="space-y-2 flex-1">
                {links.map((link) => {
                    const Icon = link.icon;
                    const isActive = location.pathname === link.path;
                    return (
                        <NavLink
                            key={link.name}
                            to={link.path}
                            className={`flex items-center gap-3 px-4 py-3 rounded-lg font-medium transition-all ${isActive
                                    ? "bg-primary/20 text-cyan-400 border border-cyan-500/20"
                                    : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                                }`}
                        >
                            <Icon className="w-5 h-5" />
                            {link.name}
                        </NavLink>
                    );
                })}
            </div>

            <div className="mt-8 pt-4 border-t border-border">
                <button className="flex items-center gap-3 px-4 py-3 w-full rounded-lg font-medium text-destructive hover:bg-destructive/10 transition-colors">
                    <LogOut className="w-5 h-5" />
                    Logout
                </button>
            </div>
        </div>
    );
}
