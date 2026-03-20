import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Settings2, BellRing, ShieldAlert, MonitorSmartphone, Volume2, Database, Download } from 'lucide-react';

export default function Settings() {
    return (
        <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in duration-500">
            <div>
                <h1 className="text-3xl font-bold tracking-tight">App Settings</h1>
                <p className="text-muted-foreground">Configure detection thresholds, alerts, and system preferences.</p>
            </div>

            <div className="grid gap-6">

                {/* Detection Sensitivity */}
                <Card className="bg-card/40 backdrop-blur-md border-border/50">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><ShieldAlert className="w-5 h-5 text-purple-400" /> Detection Sensitivity</CardTitle>
                        <CardDescription>Adjust how easily crashes and drowsiness are triggered.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="font-medium">Drowsiness Threshold (EAR)</p>
                                <p className="text-sm text-muted-foreground">Eye Aspect Ratio multiplier for blink detection</p>
                            </div>
                            <div className="flex items-center gap-2">
                                <Button variant="outline" size="sm">-</Button>
                                <span className="w-12 text-center font-mono text-sm">0.75x</span>
                                <Button variant="outline" size="sm">+</Button>
                            </div>
                        </div>

                        <div className="flex items-center justify-between">
                            <div>
                                <p className="font-medium">Crash G-Force Trigger</p>
                                <p className="text-sm text-muted-foreground">Minimum acceleration spike to confirm impact</p>
                            </div>
                            <div className="flex items-center gap-2">
                                <Button variant="outline" size="sm" disabled>-</Button>
                                <span className="w-12 text-center font-mono text-sm">3.0 G</span>
                                <Button variant="outline" size="sm">+</Button>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Alerts & Audio */}
                <Card className="bg-card/40 backdrop-blur-md border-border/50">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><BellRing className="w-5 h-5 text-rose-400" /> Alerts & Audio</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="flex items-center justify-between p-3 rounded-lg border border-border/50 bg-background/50">
                            <div className="flex items-center gap-3">
                                <Volume2 className="w-4 h-4 text-muted-foreground" />
                                <div>
                                    <p className="font-medium text-sm">Drowsiness Siren Volume</p>
                                    <p className="text-xs text-muted-foreground">Played immediately when eyes remain closed.</p>
                                </div>
                            </div>
                            <Badge className="bg-cyan-500/20 text-cyan-400">High</Badge>
                        </div>

                        <div className="flex items-center justify-between p-3 rounded-lg border border-border/50 bg-background/50">
                            <div className="flex items-center gap-3">
                                <MonitorSmartphone className="w-4 h-4 text-muted-foreground" />
                                <div>
                                    <p className="font-medium text-sm">SOS Countdown Duration</p>
                                    <p className="text-xs text-muted-foreground">Time to cancel before emergency contacts are notified.</p>
                                </div>
                            </div>
                            <Badge variant="outline" className="border-slate-600 cursor-pointer">30 Seconds</Badge>
                        </div>
                    </CardContent>
                </Card>

                {/* Data & Privacy */}
                <Card className="bg-card/40 backdrop-blur-md border-border/50">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><Database className="w-5 h-5 text-cyan-400" /> Data & Privacy</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-2">
                            <p className="text-sm text-muted-foreground">AuraSafety processes all facial tracking entirely on your device. Video feeds are never sent to the cloud.</p>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-4 pt-4 border-t border-border/50">
                            <Button variant="outline" className="flex-1"><Download className="w-4 h-4 mr-2" /> Export Trip Data (CSV)</Button>
                            <Button variant="destructive" className="flex-1 bg-red-500/10 text-red-400 hover:bg-red-500/20 border-red-500/30">Clear Local Cache</Button>
                        </div>
                    </CardContent>
                </Card>

            </div>
        </div>
    );
}
