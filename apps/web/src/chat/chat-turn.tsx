import type { ReactNode } from 'react';
import { cn } from 'cn';
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Sources } from './sources';
import type { Turn } from './use-chat';

/** A question longer than this is not shown as a heading. */
const LONG_QUESTION = 120;

interface ChatTurnProps {
  turn: Turn;
  /** The last answer is what Watson is saying now; the earlier ones are plain text. */
  isLast: boolean;
  /** The part of the answer that Watson has said. */
  said: string;
  onRetry: () => void;
}

export function ChatTurn({ turn, isLast, said, onRetry }: ChatTurnProps) {
  const { question, rewritten, status, text, citations, rejectedCitations, error } = turn;
  const isTold = status === 'done' && said.length === text.length;
  return (
    <article className="space-y-3" aria-busy={!isTold && status !== 'failed'}>
      <div className="space-y-1">
        <h2
          className={cn(
            'leading-tight font-extrabold wrap-anywhere whitespace-pre-wrap',
            question.length > LONG_QUESTION ? 'text-lg' : 'text-xl text-balance wide:text-2xl',
          )}
        >
          <span className="sr-only">You: </span>
          {question}
        </h2>
        {rewritten && <p className="text-muted-foreground">Understood as: {rewritten}</p>}
      </div>

      {status === 'waiting' && <Bubble>Let me consult my notes…</Bubble>}
      {said &&
        (isLast ? (
          <Bubble>
            <span className="sr-only">Dr. Watson: </span>
            {said}
          </Bubble>
        ) : (
          <p className="pl-4 font-serif text-lg leading-normal font-normal wrap-anywhere whitespace-pre-wrap text-muted-foreground wide:pl-7">
            <span className="sr-only">Dr. Watson: </span>
            {said}
          </p>
        ))}

      {isTold && <Sources citations={citations} rejected={rejectedCitations} isLast={isLast} />}
      {status === 'failed' && (
        <Alert variant="destructive" className="border-0 px-4 py-3 text-base">
          <AlertTitle className="font-bold">No answer this time</AlertTitle>
          <AlertDescription className="pr-12 text-base">{error}</AlertDescription>
          <AlertAction className="top-3 right-3">
            <Button
              className="h-11 bg-leather px-4 text-base font-bold text-leather-foreground hover:bg-leather/85"
              onClick={onRetry}
            >
              Try again
            </Button>
          </AlertAction>
        </Alert>
      )}
    </article>
  );
}

function Bubble({ children }: { children: ReactNode }) {
  return (
    <div className="relative rounded-2xl bg-card px-4.5 py-4 text-card-foreground wide:rounded-3xl wide:px-7 wide:py-5">
      <svg
        aria-hidden
        viewBox="0 0 60 40"
        className="absolute bottom-5 -left-14 hidden h-10 w-15 fill-card wide:block"
      >
        <path d="M60 0L0 34H60Z" />
      </svg>
      <p className="font-serif text-lg leading-normal font-normal wrap-anywhere whitespace-pre-wrap wide:text-xl wide:leading-relaxed">
        {children}
      </p>
    </div>
  );
}
