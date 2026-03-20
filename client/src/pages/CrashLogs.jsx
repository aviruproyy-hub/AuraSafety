import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ShieldAlert, MapPin, Activity, PhoneCall, AlertTriangle, ArrowRight } from 'lucide-react';

const mockLogs = [
    { id: 1, date: '2026-03-08 14:05', type: 'Drowsiness', severity: 'High', location: 'I-95 North, Mile 42', status: 'Alerted' },
    { id: 2, date: '2026-03-05 09:12', type: 'Hard Braking', severity: 'Medium', location: 'Downtown Ave & 4th St', status: 'Warning' },
    { id: 3, date: '2026-02-28 23:45', type: 'Crash Detected', severity: 'Severe', location: 'Route 66, Exit 12', status: 'SOS Sent' },
];

export default function CrashLogs() {
    return (
        <div className="max-w-5xl mx-auto space-y-6 animate-in fade-in duration-500">
            <div>
                <h1 className="text-3xl font-bold tracking-tight text-rose-50">Incident Logs</h1>
                <p className="text-muted-foreground">Detailed history of detected drowsiness episodes, harsh driving, and crashes.</p>
            </div>

            <div className="space-y-4">
                {mockLogs.map(log => (
                    <Card key={log.id} className={`bg-card/40 backdrop-blur-md border-border/50 hover:bg-card/60 transition-colors group cursor-pointer relative overflow-hidden ${log.severity === 'Severe' ? 'border-rose-500/50' : ''}`}>

                        {log.severity === 'Severe' && <div className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-rose-500 to-rose-900" />}

                        <CardContent className="p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                            <div className="flex items-start gap-4">
                                <div className={`p-3 rounded-xl shrink-0 border transition-colors ${log.type === 'Crash Detected' ? 'bg-rose-500/20 text-rose-400 border-rose-500/30 group-hover:bg-rose-500/30' :
                                        'bg-orange-500/10 text-orange-400 border-orange-500/20 group-hover:bg-orange-500/20'
                                    }`}>
                                    {log.type === 'Crash Detected' ? <ShieldAlert className="w-6 h-6" /> : <AlertTriangle className="w-6 h-6" />}
                                </div>

                                <div>
                                    <div className="flex items-center gap-3">
                                        <h3 className="font-semibold text-lg">{log.type}</h3>
                                        <Badge variant="outline" className={
                                            log.severity === 'Severe' || log.severity === 'High' ? 'text-rose-400 border-rose-500/50' :
                                                'text-orange-400 border-orange-500/50'
                                        }>
                                            {log.severity}
                                        </Badge>
                                    </div>

                                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 text-sm text-muted-foreground mt-2">
                                        <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> {log.location}</span>
                                        <span className="hidden sm:inline">•</span>
                                        <span className="flex items-center gap-1"><Activity className="w-3 h-3" /> {log.date}</span>
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-6 w-full md:w-auto mt-4 md:mt-0 pt-4 md:pt-0 border-t md:border-t-0 border-border/50">
                                <div className="text-right flex items-center gap-2">
                                    {log.status === 'SOS Sent' && <PhoneCall className="w-4 h-4 text-green-400 animate-pulse" />}
                                    <span className={`text-sm font-medium ${log.status === 'SOS Sent' ? 'text-green-400' : 'text-slate-400'}`}>
                                        {log.status}
                                    </span>
                                </div>

                                <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center group-hover:bg-slate-700 transition-colors shrink-0">
                                    <ArrowRight className="w-4 h-4 text-slate-300" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>
        </div>
    );
}
