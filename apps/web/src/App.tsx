import { DEFAULT_TIMEZONE } from '@jobtrack/shared';

export default function App() {
  return (
    <main className="min-h-screen bg-background p-6 text-foreground">
      <h1 className="text-xl font-semibold">JobTrack</h1>
      <p className="mt-1 text-sm text-muted-foreground">Timezone: {DEFAULT_TIMEZONE}</p>
    </main>
  );
}
