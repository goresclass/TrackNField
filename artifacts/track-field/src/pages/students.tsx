import { useState } from "react";
import { useAppState } from "@/lib/storage";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, Plus, UserCircle, Trash2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

export default function Students() {
  const { state, updateState } = useAppState();
  const [search, setSearch] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [newStudent, setNewStudent] = useState({
    id: "", name: "", grade: "", gender: "M", period: ""
  });

  const filtered = state.students.filter(s => 
    s.name.toLowerCase().includes(search.toLowerCase()) || 
    s.id.toLowerCase().includes(search.toLowerCase())
  );

  const handleAdd = () => {
    if (!newStudent.name || !newStudent.id) return;
    updateState({
      students: [...state.students, { ...newStudent, entries: [] }]
    });
    setIsOpen(false);
    setNewStudent({ id: "", name: "", grade: "", gender: "M", period: "" });
  };

  const handleDelete = (id: string) => {
    if (confirm("Delete this student?")) {
      updateState({
        students: state.students.filter(s => s.id !== id)
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight uppercase">Roster</h1>
          <p className="text-muted-foreground mt-1 text-lg">{state.students.length} Students</p>
        </div>

        <Dialog open={isOpen} onOpenChange={setIsOpen}>
          <DialogTrigger asChild>
            <Button className="w-full sm:w-auto font-bold uppercase"><Plus className="mr-2 h-4 w-4" /> Add Student</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="uppercase font-black">Add Student</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label className="uppercase text-xs font-bold text-muted-foreground">ID Number</Label>
                <Input value={newStudent.id} onChange={e => setNewStudent({...newStudent, id: e.target.value})} placeholder="e.g. 10045" />
              </div>
              <div className="space-y-2">
                <Label className="uppercase text-xs font-bold text-muted-foreground">Full Name</Label>
                <Input value={newStudent.name} onChange={e => setNewStudent({...newStudent, name: e.target.value})} placeholder="e.g. Jane Doe" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="uppercase text-xs font-bold text-muted-foreground">Grade</Label>
                  <Input value={newStudent.grade} onChange={e => setNewStudent({...newStudent, grade: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <Label className="uppercase text-xs font-bold text-muted-foreground">Gender</Label>
                  <select 
                    className="w-full h-10 px-3 py-2 bg-background border border-input rounded-md"
                    value={newStudent.gender} 
                    onChange={e => setNewStudent({...newStudent, gender: e.target.value})}
                  >
                    <option value="M">M</option>
                    <option value="F">F</option>
                    <option value="X">X</option>
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                <Label className="uppercase text-xs font-bold text-muted-foreground">Class Period</Label>
                <Input value={newStudent.period} onChange={e => setNewStudent({...newStudent, period: e.target.value})} />
              </div>
              <Button onClick={handleAdd} className="w-full font-bold uppercase mt-4">Save Student</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
        <Input 
          placeholder="Search by name or ID..." 
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="pl-10 h-12 bg-card border-border text-lg font-medium"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map(student => (
          <Card key={student.id} className="bg-card">
            <CardContent className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <Avatar className="h-12 w-12 border-2 border-border">
                  <AvatarImage src={student.photo} />
                  <AvatarFallback className="bg-secondary text-primary font-bold">
                    {student.name.substring(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <div className="font-bold text-lg">{student.name}</div>
                  <div className="text-sm font-mono text-muted-foreground flex gap-2">
                    <span>ID: {student.id}</span>
                    <span>•</span>
                    <span>Gr: {student.grade}</span>
                    <span>•</span>
                    <span>Per: {student.period}</span>
                  </div>
                </div>
              </div>
              <Button variant="ghost" size="icon" onClick={() => handleDelete(student.id)} className="text-muted-foreground hover:text-destructive">
                <Trash2 className="h-4 w-4" />
              </Button>
            </CardContent>
          </Card>
        ))}
        {filtered.length === 0 && (
          <div className="col-span-full py-12 text-center text-muted-foreground font-bold uppercase">
            No students found.
          </div>
        )}
      </div>
    </div>
  );
}
