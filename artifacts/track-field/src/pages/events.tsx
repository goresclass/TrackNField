import { useState } from "react";
import { useAppState } from "@/lib/storage";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, Trash2, Activity, Ruler, Pencil } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Event } from "@/types";

const BLANK_EVENT: Event = {
  id: "", name: "", category: "Track", groupingType: "Heats",
  scoringDirection: "lower", unit: "time", attemptsAllowed: 1,
};

function EventForm({
  value,
  onChange,
}: {
  value: Event;
  onChange: (e: Event) => void;
}) {
  return (
    <div className="space-y-4 py-2">
      <div className="space-y-2">
        <Label className="uppercase text-xs font-bold text-muted-foreground">Event Name</Label>
        <Input
          value={value.name}
          onChange={e => onChange({ ...value, name: e.target.value })}
          placeholder="e.g. 100m Dash"
          data-testid="input-event-name"
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label className="uppercase text-xs font-bold text-muted-foreground">Category</Label>
          <select
            className="w-full h-10 px-3 py-2 bg-background border border-input rounded-md font-medium"
            value={value.category}
            onChange={e => {
              const cat = e.target.value as "Track" | "Field";
              onChange({
                ...value,
                category: cat,
                groupingType: cat === "Track" ? "Heats" : "Flights",
                scoringDirection: cat === "Track" ? "lower" : "higher",
                unit: cat === "Track" ? "time" : "feet-inches",
                attemptsAllowed: cat === "Track" ? 1 : 3,
              });
            }}
            data-testid="select-category"
          >
            <option value="Track">Track</option>
            <option value="Field">Field</option>
          </select>
        </div>

        <div className="space-y-2">
          <Label className="uppercase text-xs font-bold text-muted-foreground">Unit</Label>
          <select
            className="w-full h-10 px-3 py-2 bg-background border border-input rounded-md font-medium"
            value={value.unit}
            onChange={e => onChange({ ...value, unit: e.target.value as Event["unit"] })}
            data-testid="select-unit"
          >
            <option value="time">Time (mm:ss.ss)</option>
            <option value="feet-inches">Distance (ft-in)</option>
            <option value="meters">Distance (meters)</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label className="uppercase text-xs font-bold text-muted-foreground">Scoring</Label>
          <select
            className="w-full h-10 px-3 py-2 bg-background border border-input rounded-md font-medium"
            value={value.scoringDirection}
            onChange={e => onChange({ ...value, scoringDirection: e.target.value as "lower" | "higher" })}
            data-testid="select-scoring"
          >
            <option value="lower">Lower is better (Track)</option>
            <option value="higher">Higher is better (Field)</option>
          </select>
        </div>

        <div className="space-y-2">
          <Label className="uppercase text-xs font-bold text-muted-foreground">Group Type</Label>
          <select
            className="w-full h-10 px-3 py-2 bg-background border border-input rounded-md font-medium"
            value={value.groupingType}
            onChange={e => onChange({ ...value, groupingType: e.target.value as "Heats" | "Flights" })}
            data-testid="select-grouping"
          >
            <option value="Heats">Heats (Track)</option>
            <option value="Flights">Flights (Field)</option>
          </select>
        </div>
      </div>

      <div className="space-y-2">
        <Label className="uppercase text-xs font-bold text-muted-foreground">
          Attempts Allowed
        </Label>
        <Input
          type="number"
          min={1}
          max={10}
          value={value.attemptsAllowed}
          onChange={e => onChange({ ...value, attemptsAllowed: Math.max(1, parseInt(e.target.value) || 1) })}
          className="font-bold text-lg h-12"
          data-testid="input-attempts"
        />
        <p className="text-xs text-muted-foreground">
          How many attempts/trials each athlete gets (e.g. 1 for races, 3–6 for throws and jumps)
        </p>
      </div>
    </div>
  );
}

export default function Events() {
  const { state, updateState } = useAppState();
  const [addOpen, setAddOpen] = useState(false);
  const [newEvent, setNewEvent] = useState<Event>({ ...BLANK_EVENT });
  const [editingEvent, setEditingEvent] = useState<Event | null>(null);

  const handleAdd = () => {
    if (!newEvent.name.trim()) return;
    const id = newEvent.name.toLowerCase().replace(/[^a-z0-9]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || `event-${Date.now()}`;
    const alreadyExists = state.events.some(e => e.id === id);
    const finalId = alreadyExists ? `${id}-${Date.now()}` : id;
    updateState({ events: [...state.events, { ...newEvent, id: finalId }] });
    setAddOpen(false);
    setNewEvent({ ...BLANK_EVENT });
  };

  const handleEditSave = () => {
    if (!editingEvent || !editingEvent.name.trim()) return;
    updateState({
      events: state.events.map(e => e.id === editingEvent.id ? editingEvent : e),
    });
    setEditingEvent(null);
  };

  const handleDelete = (id: string) => {
    if (confirm("Delete this event? This will remove all entries and marks for it.")) {
      updateState({
        events: state.events.filter(e => e.id !== id),
        students: state.students.map(s => ({
          ...s,
          entries: s.entries.filter(en => en.eventId !== id),
        })),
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

        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogTrigger asChild>
            <Button className="w-full sm:w-auto font-bold uppercase" data-testid="button-add-event">
              <Plus className="mr-2 h-4 w-4" /> Add Event
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="uppercase font-black">Add Event</DialogTitle>
            </DialogHeader>
            <EventForm value={newEvent} onChange={setNewEvent} />
            <Button onClick={handleAdd} className="w-full font-bold uppercase mt-2" data-testid="button-save-event">
              Save Event
            </Button>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {state.events.map(event => (
          <Card key={event.id} className="bg-card" data-testid={`card-event-${event.id}`}>
            <CardContent className="p-5 flex items-start justify-between gap-3">
              <div className="flex items-start gap-4 min-w-0">
                <div className="p-3 bg-secondary rounded-lg text-primary shrink-0">
                  {event.category === "Track" ? <Activity size={24} /> : <Ruler size={24} />}
                </div>
                <div className="min-w-0">
                  <div className="font-black text-xl uppercase mb-2 leading-tight truncate">{event.name}</div>
                  <div className="flex flex-wrap gap-1.5 text-xs font-mono font-bold">
                    <span className="px-2 py-1 bg-secondary text-secondary-foreground rounded">{event.category}</span>
                    <span className="px-2 py-1 bg-secondary text-secondary-foreground rounded">{event.groupingType}</span>
                    <span className="px-2 py-1 bg-secondary text-secondary-foreground rounded">{event.unit}</span>
                    <span className="px-2 py-1 bg-primary/20 text-primary rounded border border-primary/30">
                      {event.attemptsAllowed} attempt{event.attemptsAllowed !== 1 ? "s" : ""}
                    </span>
                    <span className="px-2 py-1 bg-secondary text-secondary-foreground rounded">
                      {event.scoringDirection === "lower" ? "↓ lower wins" : "↑ higher wins"}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex gap-1 shrink-0">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setEditingEvent({ ...event })}
                  className="text-muted-foreground hover:text-primary"
                  data-testid={`button-edit-event-${event.id}`}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => handleDelete(event.id)}
                  className="text-muted-foreground hover:text-destructive"
                  data-testid={`button-delete-event-${event.id}`}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
        {state.events.length === 0 && (
          <div className="col-span-full py-12 text-center text-muted-foreground font-bold uppercase">
            No events added yet.
          </div>
        )}
      </div>

      <Dialog open={!!editingEvent} onOpenChange={open => { if (!open) setEditingEvent(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="uppercase font-black">Edit Event</DialogTitle>
          </DialogHeader>
          {editingEvent && (
            <>
              <EventForm value={editingEvent} onChange={setEditingEvent} />
              <Button onClick={handleEditSave} className="w-full font-bold uppercase mt-2" data-testid="button-save-edit-event">
                Save Changes
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
