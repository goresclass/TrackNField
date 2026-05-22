import { useAppState } from "@/lib/storage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, Activity, Layers, Trophy } from "lucide-react";
import { Link } from "wouter";

export default function Dashboard() {
  const { state } = useAppState();

  const totalEntries = state.students.reduce((acc, s) => acc + s.entries.length, 0);
  const studentsWithEntries = state.students.filter(s => s.entries.length > 0).length;
  
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black tracking-tight text-foreground uppercase">Dashboard</h1>
        <p className="text-muted-foreground mt-1 text-lg">Meet Overview</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link href="/students" className="block">
          <Card className="hover:border-primary transition-colors cursor-pointer bg-card">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-bold uppercase text-muted-foreground">Total Students</CardTitle>
              <Users className="h-5 w-5 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-4xl font-black">{state.students.length}</div>
              <p className="text-sm text-muted-foreground mt-1">
                {studentsWithEntries} with entries
              </p>
            </CardContent>
          </Card>
        </Link>

        <Link href="/events" className="block">
          <Card className="hover:border-primary transition-colors cursor-pointer bg-card">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-bold uppercase text-muted-foreground">Events</CardTitle>
              <Activity className="h-5 w-5 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-4xl font-black">{state.events.length}</div>
              <p className="text-sm text-muted-foreground mt-1">
                {state.events.filter(e => e.category === "Track").length} Track / {state.events.filter(e => e.category === "Field").length} Field
              </p>
            </CardContent>
          </Card>
        </Link>

        <Link href="/assignments" className="block">
          <Card className="hover:border-primary transition-colors cursor-pointer bg-card">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-bold uppercase text-muted-foreground">Total Entries</CardTitle>
              <Layers className="h-5 w-5 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-4xl font-black">{totalEntries}</div>
              <p className="text-sm text-muted-foreground mt-1">
                Across all events
              </p>
            </CardContent>
          </Card>
        </Link>
      </div>

      {state.students.length === 0 && state.events.length === 0 && (
        <Card className="border-dashed border-2 border-muted-foreground/25 bg-transparent mt-8">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Trophy className="h-12 w-12 text-muted-foreground mb-4 opacity-20" />
            <h3 className="text-xl font-bold uppercase mb-2">No Data Found</h3>
            <p className="text-muted-foreground mb-6 max-w-md">
              Get started by importing a CSV of your roster, or manually add events and students.
            </p>
            <div className="flex flex-wrap gap-4 justify-center">
              <Link href="/import" className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-8 py-2 text-sm font-bold uppercase text-primary-foreground hover:bg-primary/90">
                Import CSV
              </Link>
              <Link href="/events" className="inline-flex h-10 items-center justify-center rounded-md border border-input bg-background px-8 py-2 text-sm font-bold uppercase hover:bg-accent hover:text-accent-foreground">
                Add Events
              </Link>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
