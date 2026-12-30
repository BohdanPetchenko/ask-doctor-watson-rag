import { type RefObject, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

interface ComposerProps {
  isBusy: boolean;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onSend: (question: string) => void;
}

export function Composer({ isBusy, inputRef, onSend }: ComposerProps) {
  const [draft, setDraft] = useState('');
  const question = draft.trim();

  const send = () => {
    if (!question || isBusy) return;
    onSend(question);
    setDraft('');
  };

  return (
    <form
      className="flex items-end gap-2 rounded-xl bg-card p-1.5 text-card-foreground focus-within:ring-3 focus-within:ring-ring"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <Textarea
        ref={inputRef}
        autoFocus
        aria-label="Your question"
        placeholder="Ask about a case, in English…"
        className="max-h-40 min-h-11 resize-none border-0 px-3 py-2 text-lg leading-7 placeholder:text-card-foreground/70 focus-visible:ring-0 md:text-lg"
        maxLength={1000}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          // During IME input Enter confirms a word.
          if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
          event.preventDefault();
          send();
        }}
      />
      <Button
        type="submit"
        className="h-11 bg-leather px-5 text-lg font-bold text-leather-foreground hover:bg-leather/85"
        disabled={!question || isBusy}
      >
        Ask
      </Button>
    </form>
  );
}
