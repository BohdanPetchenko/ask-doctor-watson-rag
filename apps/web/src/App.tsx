import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

interface HealthReport {
  status: 'ok' | 'error';
  database: 'up' | 'down';
  pgvector: string | null;
}

type State =
  { kind: 'loading' } | { kind: 'unreachable' } | { kind: 'ready'; report: HealthReport };

async function fetchHealth(signal: AbortSignal): Promise<HealthReport> {
  const response = await fetch('/api/health', { signal });
  // 503 still carries a report. Anything else means the API itself did not answer.
  if (!response.ok && response.status !== 503) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as HealthReport;
}

export function App() {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(controller.signal)
      .then((report) => setState({ kind: 'ready', report }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ kind: 'unreachable' });
      });
    return () => controller.abort();
  }, [attempt]);

  const retry = () => {
    setState({ kind: 'loading' });
    setAttempt((current) => current + 1);
  };

  return (
    <main className="flex min-h-svh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>
            <h1>Doctor Watson</h1>
          </CardTitle>
          <CardDescription>System status</CardDescription>
        </CardHeader>
        <CardContent role="status" className="min-h-24">
          {state.kind === 'loading' && <p className="text-muted-foreground">Checking…</p>}
          {state.kind === 'unreachable' && <p className="text-destructive">API is unreachable.</p>}
          {state.kind === 'ready' && (
            <dl className="space-y-3">
              <StatusRow label="API" value="up" healthy />
              <StatusRow
                label="Database"
                value={state.report.database}
                healthy={state.report.database === 'up'}
              />
              <StatusRow
                label="pgvector"
                value={state.report.pgvector ?? 'not available'}
                healthy={state.report.pgvector !== null}
              />
            </dl>
          )}
        </CardContent>
        <CardFooter>
          <Button variant="outline" onClick={retry} disabled={state.kind === 'loading'}>
            Check again
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
}

function StatusRow({ label, value, healthy }: { label: string; value: string; healthy: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <dt>{label}</dt>
      <dd>
        <Badge variant={healthy ? 'secondary' : 'destructive'}>{value}</Badge>
      </dd>
    </div>
  );
}
