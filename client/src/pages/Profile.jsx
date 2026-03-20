import { useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { User, Activity, Car, PhoneCall, Plus, Trash2, Heart } from 'lucide-react';

export default function Profile() {
    const [contacts, setContacts] = useState([
        { id: 1, name: 'Mom', phone: '+1 234 567 8900', relation: 'Family' },
        { id: 2, name: 'John Doe', phone: '+1 987 654 3210', relation: 'Spouse' }
    ]);

    return (
        <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in duration-500">
            <div>
                <h1 className="text-3xl font-bold tracking-tight">Profile & Settings</h1>
                <p className="text-muted-foreground">Manage your emergency info and vehicle details.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

                {/* Personal Info */}
                <Card className="bg-card/40 backdrop-blur-md border-border/50">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><User className="w-5 h-5 text-cyan-400" /> Personal Information</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-1">
                            <label className="text-sm font-medium text-muted-foreground">Full Name</label>
                            <Input defaultValue="Driver Name" className="bg-background/50" />
                        </div>
                        <div className="space-y-1">
                            <label className="text-sm font-medium text-muted-foreground">Email</label>
                            <Input defaultValue="driver@example.com" disabled className="bg-background/50" />
                        </div>
                        <div className="space-y-1">
                            <label className="text-sm font-medium text-muted-foreground">Phone</label>
                            <Input defaultValue="+1 555 123 4567" className="bg-background/50" />
                        </div>
                        <Button className="w-full mt-2 bg-slate-800 hover:bg-slate-700 text-cyan-400">Save Changes</Button>
                    </CardContent>
                </Card>

                {/* Medical Info */}
                <Card className="bg-card/40 backdrop-blur-md border-border/50">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><Heart className="w-5 h-5 text-rose-400" /> Medical ID</CardTitle>
                        <CardDescription>Shared with responders in case of severe crash</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1">
                                <label className="text-sm font-medium text-muted-foreground">Blood Group</label>
                                <Input defaultValue="O+" className="bg-background/50" />
                            </div>
                            <div className="space-y-1">
                                <label className="text-sm font-medium text-muted-foreground">Organ Donor</label>
                                <Input defaultValue="Yes" className="bg-background/50" />
                            </div>
                        </div>
                        <div className="space-y-1">
                            <label className="text-sm font-medium text-muted-foreground">Allergies</label>
                            <Input defaultValue="Penicillin" className="bg-background/50" />
                        </div>
                        <div className="space-y-1">
                            <label className="text-sm font-medium text-muted-foreground">Medical Conditions</label>
                            <Input defaultValue="Asthma" className="bg-background/50" />
                        </div>
                        <Button className="w-full mt-2 bg-slate-800 hover:bg-slate-700 text-rose-400">Update Medical ID</Button>
                    </CardContent>
                </Card>

                {/* Emergency Contacts */}
                <Card className="md:col-span-2 bg-card/40 backdrop-blur-md border-border/50">
                    <CardHeader className="flex flex-row items-center justify-between">
                        <div>
                            <CardTitle className="flex items-center gap-2"><PhoneCall className="w-5 h-5 text-purple-400" /> Emergency Contacts</CardTitle>
                            <CardDescription>We will automatically text and call these contacts if a crash is detected.</CardDescription>
                        </div>
                        <Button size="sm" className="bg-purple-500/20 text-purple-400 hover:bg-purple-500/30 border border-purple-500/30">
                            <Plus className="w-4 h-4 mr-2" /> Add Contact
                        </Button>
                    </CardHeader>
                    <CardContent>
                        <div className="grid gap-4">
                            {contacts.map((contact, index) => (
                                <div key={contact.id} className="flex items-center justify-between p-4 bg-background/50 rounded-xl border border-border/50">
                                    <div className="flex items-center gap-4">
                                        <Badge className="bg-slate-800 text-slate-300">#{index + 1}</Badge>
                                        <div>
                                            <p className="font-medium text-slate-200">{contact.name}</p>
                                            <p className="text-sm text-muted-foreground">{contact.relation} • {contact.phone}</p>
                                        </div>
                                    </div>
                                    <Button size="icon" variant="ghost" className="text-rose-400 hover:text-rose-300 hover:bg-rose-500/10">
                                        <Trash2 className="w-5 h-5" />
                                    </Button>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>

            </div>
        </div>
    );
}
