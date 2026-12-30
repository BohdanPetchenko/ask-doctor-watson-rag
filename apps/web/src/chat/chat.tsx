import { SquarePenIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { ChatTurn } from './chat-turn';
import { Composer } from './composer';
import { useChat } from './use-chat';

const EXAMPLES = [
  'Where does Holmes keep his tobacco?',
  'What was the speckled band?',
  'How did Holmes survive the Reichenbach Falls?',
];

/** How close to the end the page must be to keep following the answer. */
const FOLLOW_DISTANCE = 160;

export function Chat() {
  const { turns, isBusy, ask, retry, reset } = useChat();
  const input = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const lastId = turns.at(-1)?.id;

  useEffect(() => {
    end.current?.scrollIntoView();
  }, [lastId]);

  // A reader who has scrolled up is not pulled back.
  useEffect(() => {
    const { scrollHeight, clientHeight, scrollTop } = document.documentElement;
    if (scrollHeight - clientHeight - scrollTop < FOLLOW_DISTANCE) end.current?.scrollIntoView();
  }, [turns]);

  const send = (question: string) => {
    ask(question);
    input.current?.focus();
  };

  return (
    <div className="mx-auto flex min-h-svh max-w-2xl flex-col px-4">
      <header className="sticky top-0 z-10 flex h-14 items-center justify-between bg-background">
        <h1 className="font-serif text-lg font-semibold">Doctor Watson</h1>
        <Button
          variant="ghost"
          size="sm"
          disabled={!turns.length}
          onClick={() => {
            reset();
            input.current?.focus();
          }}
        >
          <SquarePenIcon />
          New conversation
        </Button>
      </header>

      <main className="flex flex-1 flex-col py-6">
        {turns.length ? (
          <div role="log" aria-label="Conversation" className="space-y-10">
            {turns.map((turn) => (
              <ChatTurn key={turn.id} turn={turn} onRetry={retry} />
            ))}
          </div>
        ) : (
          <div className="my-auto space-y-6">
            <div className="space-y-2">
              <h2 className="font-serif text-3xl text-balance">
                Which of our cases shall we revisit?
              </h2>
              <p className="text-muted-foreground">
                Dr. Watson answers from the sixty original stories and shows the lines he relies on.
              </p>
            </div>
            <ul className="flex flex-col items-start gap-2">
              {EXAMPLES.map((question) => (
                <li key={question}>
                  <Button
                    variant="outline"
                    className="h-auto py-2 text-left whitespace-normal"
                    onClick={() => send(question)}
                  >
                    {question}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div ref={end} className="scroll-mb-40" />
      </main>

      <footer className="sticky bottom-0 bg-background pb-4">
        <Composer isBusy={isBusy} inputRef={input} onSend={send} />
      </footer>
    </div>
  );
}
