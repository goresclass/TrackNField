import { useState } from "react";
import { useAppState } from "@/lib/storage";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, Trash2, Activity, Hash, Ruler } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Event } from "@/types";

export default function Events() {
  const { state, updateState } = useAppState();
  const [isOpen, setIsOpen] = useState(false);
  const [newEvent, setNewEvent] = useState<Event>({
    id: "", name: "", category: "Track", groupingType: "Heats", scoringDirection: "lower", unit: "time", attemptsAllowed: 1
  });

  const handleAdd = () => {
    if (!newEvent.name) return;
    const id = newEvent.name.toLowerCase().replace(/[^a-z0-9]/g, "-");
    updateState({
      events: [...state.events, { ...newEvent, id }]
    });
    setIsOpen(false);
    setNewEvent({ id: "", name: "", category: "Track", groupingType: "Heats", scoringDirection: "lower", unit: "time", attemptsAllowed: 1 });
  };

  const handleDelete = (id: string) => {
    if (confirm("Delete this event? This will remove all entries and marks for it.")) {
      updateState({
        events: state.events.filter(e => e.id !== id),
        students: state.students.map(s => ({
          ...s,
          entries: s.entries.filter(en => en.eventId !== id)
        }))
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight uppercase">Events</h1>
          <p className="text-muted-foreground mt-1 text-lg">{state.events.length} Active Events</p>
        </div>

        <Dialog open={isOpen} onOpenChange={setIsOpen}>
          <DialogTrigger asChild>
            <Button className="w-full sm:w-auto font-bold uppercase"><Plus className="mr-2 h-4 w-4" /> Add Event</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="uppercase font-black">Add Event</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label className="uppercase text-xs font-bold text-muted-foreground">Event Name</Label>
                <Input value={newEvent.name} onChange={e => setNewEvent({...newEvent, name: e.target.value})} placeholder="e.g. 100m Dash" />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="uppercase text-xs font-bold text-muted-foreground">Category</Label>
                  <select 
                    className="w-full h-10 px-3 py-2 bg-background border border-input rounded-md font-medium"
                    value={newEvent.category} 
                    onChange={e => {
                      const cat = e.target.value as "Track" | "Field";
                      setNewEvent({
                        ...newEvent, 
                        category: cat,
                        groupingType: cat === "Track" ? "Heats" : "Flights",
                        scoringDirection: cat === "Track" ? "lower" : "higher",
                        unit: cat === "Track" ? "time" : "feet-inches",
                        attemptsAllowed: cat === "Track" ? 1 : 3
                      });
                    }}
                  >
                    <option value="Track">Track</option>
                    <option value="Field">Field</option>
                  </select>
                </div>
                
                <div className="space-y-2">
                  <Label className="uppercase text-xs font-bold text-muted-foreground">Unit</Label>
                  <select 
                    className="w-full h-10 px-3 py-2 bg-background border border-input rounded-md font-medium"
                    value={newEvent.unit} 
                    onChange={e => setNewEvent({...newEvent, unit: e.target.value as any})}
                  >
                    <option value="time">Time (mm:ss.ss)</option>
                    <option value="feet-inches">Distance (ft-in)</option>
                    <option value="meters">Distance (meters)</option>
                  </select>
                </div>
              </div>

              <Button onClick={handleAdd} className="w-full font-bold uppercase mt-4">Save Event</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {state.events.map(event => (
          <Card key={event.id} className="bg-card">
            <CardContent className="p-5 flex items-start justify-between">
              <div className="flex items-start gap-4">
                <div className="p-3 bg-secondary rounded-lg text-primary">
                  {event.category === "Track" ? <Activity size={24} /> : <Ruler size={24} />}
                </div>
                <div>
                  <div className="font-black text-xl uppercase mb-1">{event.name}</div>
                  <div className="flex flex-wrap gap-2 text-xs font-mono font-bold">
                    <span className="px-2 py-1 bg-secondary text-secondary-foreground rounded">{event.category}</span>
                    <span className="px-2 py-1 bg-secondary text-secondary-foreground rounded">{event.groupingType}</span>
                    <span className="px-2 py-1 bg-secondary text-secondary-foreground rounded">{event.unit}</span>
                    <span className="px-2 py-1 bg-secondary text-secondary-foreground rounded">{event.attemptsAllowed} attempt(s)</span>
                  </div>
                </div>
              </div>
              <Button variant="ghost" size="icon" onClick={() => handleDelete(event.id)} className="text-muted-foreground hover:text-destructive shrink-0">
                <Trash2 className="h-4 w-4" />
              </Button>
            </CardContent>
          </Card>
        ))}
        {state.events.length === 0 && (
          <div className="col-span-full py-12 text-center text-muted-foreground font-bold uppercase">
            No events added.
          </div>
        )}
      </div>
    </div>
  );
}
