import { useState } from "react";
import { useAppState } from "@/lib/storage";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Search, Plus, X, Activity, Ruler } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function Assignments() {
  const { state, updateState } = useAppState();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [filterGrade, setFilterGrade] = useState("");
  const [filterGender, setFilterGender] = useState("");
  const [filterPeriod, setFilterPeriod] = useState("");
  const [selectedEventId, setSelectedEventId] = useState<string>("");

  const grades = Array.from(new Set(state.students.map(s => s.grade).filter(Boolean))).sort();
  const genders = Array.from(new Set(state.students.map(s => s.gender).filter(Boolean))).sort();
  const periods = Array.from(new Set(state.students.map(s => s.period).filter(Boolean))).sort();

  const filtered = state.students.filter(s => {
    const matchSearch = !search || s.name.toLowerCase().includes(search.toLowerCase()) || s.id.toLowerCase().includes(search.toLowerCase());
    const matchGrade = !filterGrade || s.grade === filterGrade;
    const matchGender = !filterGender || s.gender === filterGender;
    const matchPeriod = !filterPeriod || s.period === filterPeriod;
    return matchSearch && matchGrade && matchGender && matchPeriod;
  });

  const isAssigned = (studentId: string, eventId: string) => {
    const student = state.students.find(s => s.id === studentId);
    return student?.entries.some(e => e.eventId === eventId) ?? false;
  };

  const assign = (studentId: string, eventId: string) => {
    const updated = state.students.map(s => {
      if (s.id !== studentId) return s;
      if (s.entries.some(e => e.eventId === eventId)) return s;
      return { ...s, entries: [...s.entries, { eventId, group: 0, marks: [] }] };
    });
    updateState({ students: updated });
    const event = state.events.find(e => e.id === eventId);
    const student = state.students.find(s => s.id === studentId);
    toast({ title: `${student?.name} assigned to ${event?.name}` });
  };

  const unassign = (studentId: string, eventId: string) => {
    const updated = state.students.map(s => {
      if (s.id !== studentId) return s;
      return { ...s, entries: s.entries.filter(e => e.eventId !== eventId) };
    });
    updateState({ students: updated });
  };

  const assignAll = (eventId: string) => {
    const updated = state.students.map(s => {
      if (!filtered.find(f => f.id === s.id)) return s;
      if (s.entries.some(e => e.eventId === eventId)) return s;
      return { ...s, entries: [...s.entries, { eventId, group: 0, marks: [] }] };
    });
    updateState({ students: updated });
    toast({ title: `Assigned ${filtered.length} students to event` });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black tracking-tight uppercase">Assignments</h1>
        <p className="text-muted-foreground mt-1 text-lg">Assign students to events</p>
      </div>

      <div className="flex flex-col gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name or ID..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-10 h-12 bg-card border-border text-lg font-medium"
            data-testid="input-assignment-search"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            className="h-10 px-3 py-2 bg-card border border-border rounded-md font-medium text-sm"
            value={filterGrade}
            onChange={e => setFilterGrade(e.target.value)}
            data-testid="select-filter-grade"
          >
            <option value="">All Grades</option>
            {grades.map(g => <option key={g} value={g}>Grade {g}</option>)}
          </select>
          <select
            className="h-10 px-3 py-2 bg-card border border-border rounded-md font-medium text-sm"
            value={filterGender}
            onChange={e => setFilterGender(e.target.value)}
            data-testid="select-filter-gender"
          >
            <option value="">All Genders</option>
            {genders.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
          <select
            className="h-10 px-3 py-2 bg-card border border-border rounded-md font-medium text-sm"
            value={filterPeriod}
            onChange={e => setFilterPeriod(e.target.value)}
            data-testid="select-filter-period"
          >
            <option value="">All Periods</option>
            {periods.map(p => <option key={p} value={p}>Period {p}</option>)}
          </select>
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <span className="text-xs font-bold uppercase text-muted-foreground">Quick assign all filtered to:</span>
          {state.events.map(ev => (
            <Button
              key={ev.id}
              size="sm"
              variant="outline"
              className="font-bold uppercase text-xs"
              onClick={() => assignAll(ev.id)}
              data-testid={`button-assign-all-${ev.id}`}
            >
              <Plus className="h-3 w-3 mr-1" />
              {ev.name}
            </Button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {filtered.map(student => (
          <Card key={student.id} className="bg-card" data-testid={`card-student-${student.id}`}>
            <CardContent className="p-4">
              <div className="flex items-start gap-4">
                <Avatar className="h-12 w-12 border-2 border-border shrink-0">
                  <AvatarImage src={student.photo} />
                  <AvatarFallback className="bg-secondary text-primary font-bold">
                    {student.name.substring(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-lg">{student.name}</div>
                  <div className="text-xs font-mono text-muted-foreground mb-3">
                    ID: {student.id} | Gr: {student.grade} | {student.gender} | Per: {student.period}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {state.events.map(ev => {
                      const assigned = isAssigned(student.id, ev.id);
                      return (
                        <button
                          key={ev.id}
                          onClick={() => assigned ? unassign(student.id, ev.id) : assign(student.id, ev.id)}
                          data-testid={`button-toggle-${student.id}-${ev.id}`}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold uppercase transition-colors border ${
                            assigned
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-card text-muted-foreground border-border hover:border-primary hover:text-primary"
                          }`}
                        >
                          {ev.category === "Track" ? <Activity size={12} /> : <Ruler size={12} />}
                          {ev.name}
                          {assigned && <X size={10} />}
                        </button>
                      );
                    })}
                    {state.events.length === 0 && (
                      <span className="text-xs text-muted-foreground italic">No events created yet</span>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
        {filtered.length === 0 && (
          <div className="py-12 text-center text-muted-foreground font-bold uppercase">
            No students match the current filters.
          </div>
        )}
      </div>
    </div>
  );
}
