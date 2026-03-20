import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Map, Clock, AlertTriangle, ArrowRight } from 'lucide-react';

const mockTrips = [
    { id: 1, date: 'Today, 8:30 AM', duration: '45m', distance: '24 km', score: 98, destination: 'Downtown Metro' },
    { id: 2, date: 'Yesterday, 5:15 PM', duration: '1h 10m', distance: '42 km', score: 85, destination: 'Home (Route 95)' },
    { id: 3, date: 'Mar 05, 9:00 AM', duration: '20m', distance: '8 km', score: 100, destination: 'Grocery Store' },
];

export default function TripHistory() {
    return (
        <div className="max-w-5xl mx-auto space-y-6 animate-in fade-in duration-500">
            <div>
                <h1 className="text-3xl font-bold tracking-tight">Trip History</h1>
                <p className="text-muted-foreground">Review your past routes and driving performance.</p>
            </div>

            <div className="space-y-4">
                {mockTrips.map(trip => (
                    <Card key={trip.id} className="bg-card/40 backdrop-blur-md border-border/50 hover:bg-card/60 transition-colors group cursor-pointer">
                        <CardContent className="p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                            <div className="flex items-start gap-4">
                                <div className="bg-primary/10 p-3 rounded-full shrink-0 group-hover:bg-cyan-500/20 transition-colors border border-cyan-500/10">
                                    <Map className="w-6 h-6 text-cyan-400" />
                                </div>
                                <div>
                                    <h3 className="font-semibold text-lg">{trip.destination}</h3>
                                    <div className="flex items-center gap-3 text-sm text-muted-foreground mt-1">
                                        <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {trip.date}</span>
                                        <span>•</span>
                                        <span>{trip.distance}</span>
                                        <span>•</span>
                                        <span>{trip.duration}</span>
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center gap-6 w-full md:w-auto mt-4 md:mt-0 pt-4 md:pt-0 border-t md:border-t-0 border-border/50">
                                <div className="text-center">
                                    <p className="text-xs text-muted-foreground font-medium mb-1">Safety Score</p>
                                    <Badge className={
                                        trip.score >= 95 ? 'bg-green-500/20 text-green-400 border-green-500/30' :
                                            trip.score >= 80 ? 'bg-orange-500/20 text-orange-400 border-orange-500/30' :
                                                'bg-red-500/20 text-red-400 border-red-500/30'
                                    }>
                                        {trip.score}
                                    </Badge>
                                </div>

                                <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center group-hover:bg-cyan-500 group-hover:text-slate-900 transition-colors">
                                    <ArrowRight className="w-4 h-4" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>
        </div>
    );
}
