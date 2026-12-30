import { SquarePenIcon, Volume2Icon, VolumeXIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Toggle } from '@/components/ui/toggle';
import { type Mood, Room } from '../room/room';
import { ChatTurn } from './chat-turn';
import { Composer } from './composer';
import { useChat } from './use-chat';
import { useSpeech } from './use-speech';
import { useVoice } from './use-voice';

const EXAMPLES = [
  'Where does Holmes keep his tobacco?',
  'What was the speckled band?',
  'How did Holmes survive the Reichenbach Falls?',
];

/** How close to the end the conversation must be to keep following the answer. */
const FOLLOW_DISTANCE = 40;
/** Height of the faded edge at the top of the conversation. */
const FADE_HEIGHT = 32;

export function Chat() {
  const { turns, isBusy, ask, retry, reset } = useChat();
  const last = turns.at(-1);
  const voice = useVoice(last);
  const { said, isSpeaking, mouth, lean } = useSpeech(last, voice.heard);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const isFollowing = useRef(true);
  const lastId = last?.id;

  // Must run before the effect below, which does the scrolling.
  useEffect(() => {
    isFollowing.current = true;
  }, [lastId]);

  const isTold = last?.status === 'done' && !isSpeaking;

  // Follows the answer as it is told. The sources that come after it must not push the question out
  // of view. A reader who has scrolled up is not pulled back.
  useEffect(() => {
    const view = log.current;
    if (!view || !isFollowing.current) return;
    if (!turns.length) {
      // On a small phone the welcome is taller than its place, and it is read from the top.
      view.scrollTop = 0;
      return;
    }
    const end = view.scrollHeight - view.clientHeight;
    const question = view.querySelector<HTMLElement>('article:last-child');
    view.scrollTop =
      isTold && question
        ? Math.max(view.scrollTop, Math.min(end, question.offsetTop - FADE_HEIGHT))
        : end;
  }, [turns, said, isTold]);

  const send = (question: string) => {
    ask(question);
    input.current?.focus();
  };

  let mood: Mood = 'idle';
  if (last?.status === 'waiting') mood = 'thinking';
  else if (last?.status === 'writing' || isSpeaking) mood = 'speaking';

  return (
    <div className="relative flex h-svh flex-col overflow-hidden">
      <header className="@container z-10 flex shrink-0 items-center justify-between bg-floor px-4 py-2 wide:absolute wide:top-3 wide:right-12 wide:w-(--talk) wide:bg-transparent wide:px-0">
        <h1 className="whitespace-nowrap text-2xl font-extrabold wide:text-3xl">Doctor Watson</h1>
        <div className="flex gap-2">
          {voice.isSupported && (
            <Toggle
              variant="outline"
              aria-label="Read answers aloud"
              title="Read answers aloud"
              className="size-11 border-2 p-0 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground [&_svg]:size-5!"
              pressed={voice.isOn}
              onPressedChange={voice.toggle}
            >
              {voice.isOn ? <Volume2Icon /> : <VolumeXIcon />}
            </Toggle>
          )}
          <Button
            variant="outline"
            aria-label="New conversation"
            title="New conversation"
            className="size-11 border-2 bg-transparent px-0 text-base font-bold @sm:w-auto @sm:px-4"
            disabled={!turns.length}
            onClick={() => {
              reset();
              input.current?.focus();
            }}
          >
            {/* The words do not fit beside the name on a phone. */}
            <SquarePenIcon className="size-5 @sm:hidden" />
            <span className="hidden @sm:inline">New conversation</span>
          </Button>
        </div>
      </header>

      {/*
        Without the wide layout only the part of the room around the armchair is shown. The top 29.5% are
        cut off, or more when the window is so low that the chin, at 77.5%, would not fit.
      */}
      <div className="relative h-(--scene) shrink-0 overflow-hidden [--scene:min(38svh,max(16.75rem,35vw))] wide:absolute wide:inset-0 wide:h-auto">
        <div className="absolute top-0 -left-1.5 w-[max(48rem,101%)] translate-y-[min(-29.5%,var(--scene)-77.5%)] wide:top-auto wide:bottom-0 wide:left-0 wide:w-[max(100%,160svh)] wide:translate-y-0">
          <Room mood={mood} mouth={mouth} lean={lean} />
        </div>
      </div>

      <main className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-4 wide:absolute wide:top-19 wide:right-12 wide:bottom-7 wide:w-(--talk) wide:gap-4 wide:p-0">
        {/* On wide screens the padding on the left leaves room for the tail of the bubble. */}
        <div
          ref={log}
          tabIndex={0}
          className="relative flex min-h-0 flex-1 scrollbar-thin flex-col overflow-y-auto pt-4 pb-2 outline-none focus-visible:ring-3 focus-visible:ring-ring wide:-ml-15 wide:mask-[linear-gradient(transparent,black_2rem)] wide:pt-8 wide:pl-15"
          onScroll={({ currentTarget: { scrollHeight, clientHeight, scrollTop } }) => {
            isFollowing.current = scrollHeight - clientHeight - scrollTop < FOLLOW_DISTANCE;
          }}
        >
          {turns.length ? (
            <div role="log" aria-label="Conversation" className="space-y-7 wide:mt-auto">
              {turns.map((turn) => (
                <ChatTurn
                  key={turn.id}
                  turn={turn}
                  isLast={turn === last}
                  said={turn === last ? said : turn.text}
                  onRetry={retry}
                />
              ))}
            </div>
          ) : (
            <Welcome onPick={send} />
          )}
        </div>
        <Composer isBusy={isBusy} inputRef={input} onSend={send} />
      </main>
    </div>
  );
}

function Welcome({ onPick }: { onPick: (question: string) => void }) {
  return (
    <div className="wide:mt-auto">
      <h2 className="text-3xl leading-tight font-extrabold text-balance wide:text-4xl">
        Which of our cases shall we revisit?
      </h2>
      <p className="mt-3 mb-6 text-lg text-balance text-muted-foreground">
        Dr. Watson answers from the sixty original stories and shows the lines he relies on.
      </p>
      <ul className="flex flex-col items-start gap-2.5">
        {EXAMPLES.map((question) => (
          <li key={question}>
            <Button
              className="h-auto min-h-11 rounded-xl px-4 py-2 text-left text-lg leading-snug font-bold whitespace-normal"
              onClick={() => onPick(question)}
            >
              {question}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
