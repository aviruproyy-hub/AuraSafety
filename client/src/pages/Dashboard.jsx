import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Activity, ShieldAlert, Car, Clock } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const mockData = [
    { day: 'Mon', score: 98 },
    { day: 'Tue', score: 100 },
    { day: 'Wed', score: 85 },
    { day: 'Thu', score: 92 },
    { day: 'Fri', score: 100 },
    { day: 'Sat', score: 75 },
    { day: 'Sun', score: 95 },
];

const mockLogs = [
    { id: 1, date: '2026-03-08', type: 'Drowsiness', severity: 'High', location: 'I-95 North' },
    { id: 2, date: '2026-03-05', type: 'Hard Braking', severity: 'Medium', location: 'Downtown Ave' },
    { id: 3, date: '2026-03-01', type: 'Drowsiness', severity: 'Low', location: 'Route 66' },
];

export default function Dashboard() {
    return (
        <div className="space-y-6 max-w-6xl mx-auto animate-in fade-in duration-500">

            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
                    <p className="text-muted-foreground">Welcome back. Here is your recent driving safety overview.</p>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Safety Score" value="92/100" icon={<ShieldAlert className="w-5 h-5 text-green-400" />} trend="+5% from last week" />
                <TripsCard title="Total Trips" value="48" icon={<Car className="w-5 h-5 text-cyan-400" />} trend="This month" />
                <StatCard title="Drive Time" value="12h 45m" icon={<Clock className="w-5 h-5 text-purple-400" />} trend="This week" />
                <AlertsCard title="Alerts Triggered" value="3" icon={<Activity className="w-5 h-5 text-rose-400" />} trend="-2 from last week" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                {/* Chart */}
                <Card className="col-span-1 lg:col-span-2 bg-card/40 backdrop-blur-md border-border/50">
                    <CardHeader>
                        <CardTitle>Safety Trend</CardTitle>
                        <CardDescription>Your driving safety score over the last 7 days</CardDescription>
                    </CardHeader>
                    <CardContent className="h-[300px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={mockData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="colorScore" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.8} />
                                        <stop offset="95%" stopColor="#22d3ee" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: 'hsl(var(--muted-foreground))' }} />
                                <YAxis axisLine={false} tickLine={false} tick={{ fill: 'hsl(var(--muted-foreground))' }} />
                                <Tooltip
                                    contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', borderRadius: '8px' }}
                                    itemStyle={{ color: 'hsl(var(--foreground))' }}
                                />
                                <Area type="monotone" dataKey="score" stroke="#22d3ee" strokeWidth={3} fillOpacity={1} fill="url(#colorScore)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </CardContent>
                </Card>

                {/* Recent Events List */}
                <Card className="bg-card/40 backdrop-blur-md border-border/50">
                    <CardHeader>
                        <CardTitle>Recent Alerts</CardTitle>
                        <CardDescription>Latest safety events logged</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-4">
                            {mockLogs.map(log => (
                                <div key={log.id} className="flex items-center justify-between p-3 rounded-xl bg-background/50 border border-border/50">
                                    <div>
                                        <p className="font-medium text-sm">{log.type}</p>
                                        <p className="text-xs text-muted-foreground">{log.date} • {log.location}</p>
                                    </div>
                                    <Badge variant={log.severity === 'High' ? 'destructive' : log.severity === 'Medium' ? 'default' : 'secondary'}
                                        className={log.severity === 'High' ? 'bg-rose-500 hover:bg-rose-600' : ''}>
                                        {log.severity}
                                    </Badge>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>

            </div>
        </div>
    );
}

function StatCard({ title, value, icon, trend }) {
    return (
        <Card className="bg-card/40 backdrop-blur-md border-border/50 hover:bg-card/60 transition-colors">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
                <div className="p-2 bg-background/50 rounded-lg shadow-inner">{icon}</div>
            </CardHeader>
            <CardContent>
                <div className="text-2xl font-bold">{value}</div>
                <p className="text-xs text-muted-foreground mt-1">{trend}</p>
            </CardContent>
        </Card>
    );
}

function TripsCard({ title, value, icon, trend }) {
    return <StatCard title={title} value={value} icon={icon} trend={trend} />;
}

function AlertsCard({ title, value, icon, trend }) {
    return <StatCard title={title} value={value} icon={icon} trend={trend} />;
}
