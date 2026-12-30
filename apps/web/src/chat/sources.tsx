import { ChevronRightIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import type { Citation } from './chat-api';

export function Sources({ citations, rejected }: { citations: Citation[]; rejected: number }) {
  if (!citations.length) {
    return (
      <p className="text-sm text-muted-foreground">
        {rejected
          ? 'The quotes for this answer were not found in the stories, so treat it with care.'
          : 'No sources for this answer.'}
      </p>
    );
  }
  return (
    <Collapsible>
      <CollapsibleTrigger render={<Button variant="ghost" size="sm" className="group -ml-2" />}>
        <ChevronRightIcon className="transition-transform group-aria-expanded:rotate-90" />
        Sources ({citations.length})
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="mt-2 space-y-4 border-l pl-4">
          {citations.map(({ title, label, quote }) => (
            <li key={`${title} ${label} ${quote}`}>
              <figure className="space-y-1">
                <blockquote className="font-serif whitespace-pre-line">“{quote}”</blockquote>
                <figcaption className="text-sm text-muted-foreground">
                  <cite>{title}</cite>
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
