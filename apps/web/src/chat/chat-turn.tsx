import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Sources } from './sources';
import type { Turn } from './use-chat';

export function ChatTurn({ turn, onRetry }: { turn: Turn; onRetry: () => void }) {
  const { question, rewritten, status, text, citations, rejectedCitations, error } = turn;
  return (
    <article className="space-y-4" aria-busy={status === 'waiting' || status === 'writing'}>
      <div className="flex flex-col items-end gap-1">
        <p className="max-w-[85%] rounded-2xl bg-secondary px-4 py-2 wrap-anywhere whitespace-pre-wrap text-secondary-foreground">
          <span className="sr-only">You: </span>
          {question}
        </p>
        {rewritten && (
          <p className="max-w-[85%] text-right text-sm text-muted-foreground">
            Understood as: {rewritten}
          </p>
        )}
      </div>

      {status === 'waiting' && (
        <p className="flex items-center gap-2 text-muted-foreground">
          <Spinner aria-hidden role="presentation" />
          Dr. Watson is consulting his notes…
        </p>
      )}
      {text && (
        <p className="font-serif text-lg leading-relaxed wrap-anywhere whitespace-pre-wrap">
          <span className="sr-only">Dr. Watson: </span>
          {text}
          {status === 'writing' && (
            <span
              aria-hidden
              className="ml-1 inline-block h-[1em] w-0.5 animate-pulse bg-foreground align-text-bottom"
            />
          )}
        </p>
      )}
      {status === 'done' && <Sources citations={citations} rejected={rejectedCitations} />}
      {status === 'failed' && (
        <Alert variant="destructive">
          <AlertTitle>No answer this time</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
          <AlertAction>
            <Button variant="outline" size="sm" onClick={onRetry}>
              Try again
            </Button>
          </AlertAction>
        </Alert>
      )}
    </article>
  );
}
