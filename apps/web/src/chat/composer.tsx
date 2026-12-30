import { ArrowUpIcon } from 'lucide-react';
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
      className="relative"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <Textarea
        ref={inputRef}
        autoFocus
        aria-label="Your question"
        placeholder="Ask about a case…"
        className="max-h-40 resize-none bg-background py-3 pr-14 md:text-base"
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
        size="icon"
        aria-label="Send"
        className="absolute right-2.5 bottom-2.5"
        disabled={!question || isBusy}
      >
        <ArrowUpIcon />
      </Button>
    </form>
  );
}
