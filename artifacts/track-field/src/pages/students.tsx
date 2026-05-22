import { useState } from "react";
import { useAppState } from "@/lib/storage";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, Plus, Trash2, Pencil, Download, Star, Medal, ArrowUp, ArrowDown, ArrowUpDown } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Student } from "@/types";
import { generateCSV } from "@/lib/csv";
import { saveFile } from "@/lib/saveFile";

const BLANK: Omit<Student, "entries"> = {
  id: "", name: "", grade: "", gender: "M", period: "", photo: undefined,
};

function StudentForm({
  value,
  onChange,
  idReadOnly,
}: {
  value: Omit<Student, "entries">;
  onChange: (v: Omit<Student, "entries">) => void;
  idReadOnly?: boolean;
}) {
  return (
    <div className="space-y-4 py-2">
      <div className="space-y-2">
        <Label className="uppercase text-xs font-bold text-muted-foreground">ID Number *</Label>
        <Input
          value={value.id}
          readOnly={idReadOnly}
          onChange={e => onChange({ ...value, id: e.target.value })}
          placeholder="e.g. 10045"
          className={idReadOnly ? "opacity-60 cursor-not-allowed" : ""}
          data-testid="input-student-id"
        />
        {idReadOnly && (
          <p className="text-xs text-muted-foreground">Student ID cannot be changed after creation.</p>
        )}
      </div>

      <div className="space-y-2">
        <Label className="uppercase text-xs font-bold text-muted-foreground">Full Name *</Label>
        <Input
          value={value.name}
          onChange={e => onChange({ ...value, name: e.target.value })}
          placeholder="e.g. Jane Doe"
          data-testid="input-student-name"
        />
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="space-y-2">
          <Label className="uppercase text-xs font-bold text-muted-foreground">Grade</Label>
          <Input
            value={value.grade}
            onChange={e => onChange({ ...value, grade: e.target.value })}
            placeholder="7"
            data-testid="input-student-grade"
          />
        </div>
        <div className="space-y-2">
          <Label className="uppercase text-xs font-bold text-muted-foreground">Gender</Label>
          <select
            className="w-full h-10 px-3 py-2 bg-background border border-input rounded-md font-medium"
            value={value.gender}
            onChange={e => onChange({ ...value, gender: e.target.value })}
            data-testid="select-student-gender"
          >
            <option value="M">M</option>
            <option value="F">F</option>
            <option value="X">X</option>
          </select>
        </div>
        <div className="space-y-2">
          <Label className="uppercase text-xs font-bold text-muted-foreground">Period</Label>
          <Input
            value={value.period}
            onChange={e => onChange({ ...value, period: e.target.value })}
            placeholder="3"
            data-testid="input-student-period"
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label className="uppercase text-xs font-bold text-muted-foreground">Photo URL (optional)</Label>
        <Input
          value={value.photo ?? ""}
          onChange={e => onChange({ ...value, photo: e.target.value || undefined })}
          placeholder="https://..."
          data-testid="input-student-photo"
        />
        {value.photo && (
          <div className="flex items-center gap-3 pt-1">
            <img
              src={value.photo}
              alt="preview"
              crossOrigin="anonymous"
              referrerPolicy="no-referrer"
              className="h-14 w-14 rounded-full object-cover border-2 border-border"
              onError={e => {
                (e.target as HTMLImageElement).style.display = "none";
                (e.target as HTMLImageElement).nextElementSibling?.classList.remove("hidden");
              }}
              onLoad={e => {
                (e.target as HTMLImageElement).style.display = "";
                (e.target as HTMLImageElement).nextElementSibling?.classList.add("hidden");
              }}
            />
            <p className="hidden text-xs text-destructive font-bold">
              ⚠ Image couldn't load — try a direct image link ending in .jpg or .png.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Students() {
  const { state, updateState } = useAppState();
  const [search, setSearch] = useState("");
  const [activePeriod, setActivePeriod] = useState<string>("all");
  const [addOpen, setAddOpen] = useState(false);
  const [newStudent, setNewStudent] = useState<Omit<Student, "entries">>({ ...BLANK });
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [sortBy, setSortBy] = useState<"name" | "grade" | "gender">("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  // All distinct periods sorted
  const periods = Array.from(new Set(state.students.map(s => s.period).filter(Boolean))).sort();

  const filtered = state.students.filter(s => {
    const matchesPeriod = activePeriod === "all" || s.period === activePeriod;
    const matchesSearch =
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.id.toLowerCase().includes(search.toLowerCase()) ||
      s.period.toLowerCase().includes(search.toLowerCase());
    return matchesPeriod && matchesSearch;
  });

  const lastName = (name: string) => {
    const parts = name.trim().split(/\s+/);
    return parts.length > 1 ? parts[parts.length - 1] : name;
  };

  const displayed = [...filtered].sort((a, b) => {
    let cmp = 0;
    if (sortBy === "name") cmp = lastName(a.name).localeCompare(lastName(b.name), undefined, { sensitivity: "base" });
    else if (sortBy === "grade") cmp = (a.grade ?? "").localeCompare(b.grade ?? "", undefined, { numeric: true });
    else if (sortBy === "gender") cmp = (a.gender ?? "").localeCompare(b.gender ?? "");
    return sortDir === "asc" ? cmp : -cmp;
  });

  const handleSort = (col: "name" | "grade" | "gender") => {
    if (sortBy === col) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortBy(col); setSortDir("asc"); }
  };

  const SortIcon = ({ col }: { col: "name" | "grade" | "gender" }) => {
    if (sortBy !== col) return <ArrowUpDown className="h-3 w-3 opacity-40" />;
    return sortDir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />;
  };

  const handleAdd = () => {
    if (!newStudent.name.trim() || !newStudent.id.trim()) return;
    if (state.students.some(s => s.id === newStudent.id)) {
      alert("A student with this ID already exists.");
      return;
    }
    updateState({ students: [...state.students, { ...newStudent, entries: [] }] });
    setAddOpen(false);
    setNewStudent({ ...BLANK });
  };

  const handleEditSave = () => {
    if (!editingStudent || !editingStudent.name.trim()) return;
    updateState({
      students: state.students.map(s => s.id === editingStudent.id ? { ...editingStudent } : s),
    });
    setEditingStudent(null);
  };

  const handleDelete = (id: string) => {
    if (confirm("Delete this student? All their event entries and marks will also be removed.")) {
      updateState({ students: state.students.filter(s => s.id !== id) });
    }
  };

  const handleExportCSV = async () => {
    const isPeriodFilter = activePeriod !== "all";
    const periodLabel = isPeriodFilter ? `_period${activePeriod}` : "";
    const date = new Date().toISOString().split("T")[0];
    const filename = `roster${periodLabel}_${date}.csv`;

    const sorted = [...displayed].sort((a, b) =>
      lastName(a.name).localeCompare(lastName(b.name), undefined, { sensitivity: "base" })
    );

    const headers = ["Last Name", "First Name", "Student ID", "Grade", "Gender", "Class Period", "Photo URL", "Events Assigned"];
    const data = sorted.map(s => {
      const parts = s.name.trim().split(/\s+/);
      const last = parts.length > 1 ? parts[parts.length - 1] : s.name;
      const first = parts.length > 1 ? parts.slice(0, -1).join(" ") : "";
      return [
        last,
        first,
        s.id,
        s.grade,
        s.gender,
        s.period,
        s.photoUrl ?? "",
        s.entries.map(e => {
          const ev = state.events.find(ev => ev.id === e.eventId);
          return ev?.name ?? e.eventId;
        }).join("; "),
      ];
    });

    const csv = generateCSV(headers, data);
    await saveFile(filename, new Blob([csv], { type: "text/csv" }));
  };

  const entryCount = (s: Student) => s.entries.filter(e => e.bestMark || e.status).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight uppercase">Roster</h1>
          <p className="text-muted-foreground mt-1 text-lg">
            {filtered.length} student{filtered.length !== 1 ? "s" : ""}
            {activePeriod !== "all" ? ` · Period ${activePeriod}` : ` · All Periods`}
          </p>
        </div>
        <div className="flex gap-2 w-full sm:w-auto">
          <Button
            variant="outline"
            className="font-bold uppercase flex-1 sm:flex-none"
            onClick={handleExportCSV}
            disabled={displayed.length === 0}
            data-testid="button-export-roster"
          >
            <Download className="mr-2 h-4 w-4" />
            Export CSV
          </Button>
          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogTrigger asChild>
              <Button className="font-bold uppercase flex-1 sm:flex-none" data-testid="button-add-student">
                <Plus className="mr-2 h-4 w-4" /> Add Student
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle className="uppercase font-black">Add Student</DialogTitle>
              </DialogHeader>
              <StudentForm value={newStudent} onChange={setNewStudent} />
              <Button onClick={handleAdd} className="w-full font-bold uppercase mt-2" data-testid="button-save-new-student">
                Save Student
              </Button>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Period filter tabs */}
      {periods.length > 0 && (
        <div className="flex flex-wrap gap-2" data-testid="period-filter-tabs">
          <button
            onClick={() => setActivePeriod("all")}
            className={`px-4 py-2 rounded font-bold uppercase text-sm border transition-colors ${
              activePeriod === "all"
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-card border-border text-muted-foreground hover:text-foreground"
            }`}
            data-testid="tab-period-all"
          >
            All ({state.students.length})
          </button>
          {periods.map(p => {
            const count = state.students.filter(s => s.period === p).length;
            return (
              <button
                key={p}
                onClick={() => setActivePeriod(p)}
                className={`px-4 py-2 rounded font-bold uppercase text-sm border transition-colors ${
                  activePeriod === p
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card border-border text-muted-foreground hover:text-foreground"
                }`}
                data-testid={`tab-period-${p}`}
              >
                Period {p} ({count})
              </button>
            );
          })}
        </div>
      )}

      <div className="relative">
        <Search className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search by name, ID, or period…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="pl-10 h-12 bg-card border-border text-lg font-medium"
          data-testid="input-search-students"
        />
      </div>

      {/* Sort controls */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs font-bold uppercase text-muted-foreground shrink-0">Sort by:</span>
        {(["name", "grade", "gender"] as const).map(col => (
          <button
            key={col}
            onClick={() => handleSort(col)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold uppercase border transition-colors ${
              sortBy === col
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-card border-border text-muted-foreground hover:text-foreground"
            }`}
            data-testid={`button-sort-${col}`}
          >
            {col === "name" ? "Last Name" : col.charAt(0).toUpperCase() + col.slice(1)}
            <SortIcon col={col} />
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {displayed.map(student => (
          <Card
            key={student.id}
            className="bg-card hover:border-primary/40 transition-colors cursor-pointer group"
            onClick={() => setEditingStudent({ ...student })}
            data-testid={`card-student-${student.id}`}
          >
            <CardContent className="p-4 flex items-center gap-4">
              <Avatar className="h-12 w-12 border-2 border-border shrink-0">
                <AvatarImage src={student.photo} />
                <AvatarFallback className="bg-secondary text-primary font-bold text-sm">
                  {student.name.substring(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>

              <div className="flex-1 min-w-0">
                <div className="font-bold text-lg leading-tight truncate flex items-center gap-2">
                  {student.name}
                  <Pencil size={13} className="text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                </div>
                <div className="text-sm font-mono text-muted-foreground mt-0.5 flex flex-wrap gap-x-2">
                  <span>#{student.id}</span>
                  {student.grade && <span>Gr {student.grade}</span>}
                  {student.gender && <span>{student.gender}</span>}
                  {student.period && (
                    <span className="text-primary font-bold">Per {student.period}</span>
                  )}
                </div>
                {entryCount(student) > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {student.entries.filter(e => e.bestMark || e.status).slice(0, 3).map(entry => {
                      const ev = state.events.find(ev => ev.id === entry.eventId);
                      if (!ev) return null;
                      return (
                        <span
                          key={entry.eventId}
                          className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-mono font-bold bg-primary/10 text-primary border border-primary/20"
                        >
                          {ev.name.split(" ").slice(0, 2).join(" ")}
                          {entry.bestMark ? ` · ${entry.bestMark}` : ` · ${entry.status}`}
                        </span>
                      );
                    })}
                    {entryCount(student) > 3 && (
                      <span className="text-xs text-muted-foreground font-bold">+{entryCount(student) - 3} more</span>
                    )}
                  </div>
                )}
              </div>

              <Button
                variant="ghost"
                size="icon"
                onClick={e => { e.stopPropagation(); handleDelete(student.id); }}
                className="text-muted-foreground hover:text-destructive shrink-0"
                data-testid={`button-delete-student-${student.id}`}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </CardContent>
          </Card>
        ))}
        {displayed.length === 0 && (
          <div className="col-span-full py-12 text-center text-muted-foreground font-bold uppercase">
            {search ? "No students match your search." : "No students added yet."}
          </div>
        )}
      </div>

      {/* Edit Dialog */}
      <Dialog open={!!editingStudent} onOpenChange={open => { if (!open) setEditingStudent(null); }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="uppercase font-black">Edit Student</DialogTitle>
          </DialogHeader>
          {editingStudent && (
            <>
              <StudentForm
                value={editingStudent}
                onChange={updated => setEditingStudent({ ...editingStudent, ...updated })}
                idReadOnly
              />

              {/* Event participation panel */}
              {editingStudent.entries.length > 0 && (
                <div className="mt-4">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-xs font-black uppercase text-muted-foreground tracking-wide">
                      Events ({editingStudent.entries.length})
                    </span>
                    <div className="flex-1 border-t border-border/50" />
                  </div>
                  <div className="space-y-2">
                    {editingStudent.entries.map(entry => {
                      const ev = state.events.find(ev => ev.id === entry.eventId);
                      if (!ev) return null;

                      const displayBest = entry.bestMark ?? null;
                      const groupLabel = ev.groupingType === "Heats" ? "H" : "F";

                      return (
                        <div
                          key={entry.eventId}
                          className={`rounded-lg border px-3 py-2.5 flex items-center gap-3 ${
                            entry.finalist
                              ? "border-primary/50 bg-primary/5"
                              : "border-border bg-secondary/30"
                          }`}
                          data-testid={`event-entry-${entry.eventId}`}
                        >
                          {/* Event name + group */}
                          <div className="flex-1 min-w-0">
                            <div className="font-bold text-sm truncate">{ev.name}</div>
                            <div className="text-xs font-mono text-muted-foreground mt-0.5">
                              {ev.category}
                              {entry.group > 0 && (
                                <span className="ml-2">{groupLabel}{entry.group}{entry.lane ? ` · Lane ${entry.lane}` : ""}</span>
                              )}
                            </div>
                          </div>

                          {/* Status or mark */}
                          <div className="shrink-0 text-right">
                            {entry.status ? (
                              <span className="px-2 py-0.5 rounded text-xs font-black uppercase bg-destructive/20 text-destructive border border-destructive/30">
                                {entry.status}
                              </span>
                            ) : displayBest ? (
                              <span className="font-black text-base font-mono text-primary">{displayBest}</span>
                            ) : (
                              <span className="text-xs text-muted-foreground font-mono">No mark</span>
                            )}
                          </div>

                          {/* Finalist badge */}
                          {entry.finalist && (
                            <div className="shrink-0 flex items-center gap-1 px-2 py-1 rounded bg-primary text-primary-foreground text-xs font-black uppercase">
                              <Medal size={11} />
                              Finals
                            </div>
                          )}
                          {!entry.finalist && (
                            <div className="shrink-0 w-6 flex items-center justify-center">
                              <Star size={13} className="text-muted-foreground/30" />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {editingStudent.entries.length === 0 && (
                <p className="text-xs text-muted-foreground font-bold uppercase text-center py-2 border border-dashed border-border rounded-lg mt-4">
                  No events assigned yet
                </p>
              )}

              <div className="mt-4 space-y-2">
                <Button
                  onClick={handleEditSave}
                  className="w-full font-bold uppercase"
                  data-testid="button-save-edit-student"
                >
                  Save Changes
                </Button>
                <Button
                  variant="outline"
                  className="w-full font-bold uppercase border-destructive/40 text-destructive hover:bg-destructive/10"
                  onClick={() => { setEditingStudent(null); handleDelete(editingStudent.id); }}
                  data-testid="button-delete-from-edit"
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete Student
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
