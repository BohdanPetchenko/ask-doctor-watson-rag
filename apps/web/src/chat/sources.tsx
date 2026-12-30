import { ChevronRightIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import type { Citation } from './chat-api';

interface SourcesProps {
  citations: Citation[];
  rejected: number;
  isLast: boolean;
}

export function Sources({ citations, rejected, isLast }: SourcesProps) {
  // Open under the last answer, unless the reader has decided otherwise.
  const [choice, setChoice] = useState<boolean | null>(null);
  if (!citations.length) {
    return (
      <p className="pl-4 text-muted-foreground wide:pl-7">
        {rejected
          ? 'The quotes for this answer were not found in the stories, so treat it with care.'
          : 'No sources for this answer.'}
      </p>
    );
  }
  return (
    <Collapsible
      open={choice ?? isLast}
      onOpenChange={setChoice}
      className="animate-in duration-250 ease-strong fade-in slide-in-from-bottom-2 motion-reduce:animate-none"
    >
      <CollapsibleTrigger
        render={
          <Button
            variant="ghost"
            className="group ml-1 h-11 px-3 text-base font-bold text-quote hover:text-quote aria-expanded:bg-transparent aria-expanded:text-quote wide:ml-4"
          />
        }
      >
        <ChevronRightIcon className="transition-transform group-aria-expanded:rotate-90" />
        {citations.length === 1
          ? '1 line from the stories'
          : `${citations.length} lines from the stories`}
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="grid gap-x-6 gap-y-4 px-4 pt-1 wide:grid-cols-2 wide:pr-0 wide:pl-7">
          {citations.map(({ title, label, quote }) => (
            <li key={`${title} ${label} ${quote}`} className="wide:only:col-span-2">
              <figure className="space-y-1">
                <blockquote className="font-serif leading-snug font-normal wrap-anywhere whitespace-pre-line text-quote">
                  “{quote}”
                </blockquote>
                <figcaption className="text-[0.9375rem] leading-tight font-bold">
                  <cite className="not-italic">{title}</cite>
                  {label && `, ${label}`}
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}
