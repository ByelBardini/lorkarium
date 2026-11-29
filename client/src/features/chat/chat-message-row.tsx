import type { ChatSentDto } from '@lorkarium/contracts';
import { LockIcon } from 'lucide-react';
import { memo } from 'react';
import { ProfileCardTrigger } from '@/features/profile-card/profile-card-trigger';
import { TokenFace } from '@/features/tokens/token-face';
import { EmoteText } from '@/components/emote-text';
import { ChatMessageImage } from './chat-message-image';
import {
  ReplyButton,
  ReplyQuote,
  replyOnDoubleClick,
  type QuotedMessage,
} from '@/components/message-reply';
import { UserAvatar } from '@/components/user-avatar';
import { mentionsAny, type ChatMessage } from '@/lib/chat-conversations';
import { repliesToViewer } from '@/lib/chat-replies';
import { formatClockTime } from '@/lib/clock-time';
import { initialsOf } from '@lorkarium/game-core';
import { cn } from '@/lib/utils';
import { MENTION_MARK, whisperMark } from './chat-messages';
import type { ChatPeople } from './use-chat-people';
import type { ChatTokenFace } from './use-chat-token';
import { spokenNameOf } from '@/lib/chat-speaker';

export type ChatMessageRowProps = Readonly<{
  message: ChatMessage;
  /** Same voice as the row above: no avatar, no header. */
  continued: boolean;
  people: ChatPeople;
  /** The names an `@` calls the viewer by. */
  viewerNames: readonly string[];
  /** The face of the token spoken as, from the grids open here (`null`: none open, or spoken as
   *  oneself). */
  face: ChatTokenFace | null;
  /** What a reply quotes, when this device still has it (`null` for no reply or one gone). */
  quoted: ChatMessage | null;
  /** Starts answering this message; keeps its identity across renders (the row is a `memo`). */
  onReply: (message: ChatMessage) => void;
}>;

/** One message of the feed: the author (or the character spoken as, in the display serif and
 *  italic, with who played it below), the whisper mark in text, the time and the text. A mention
 *  of the viewer gets the gold rule and says so to the screen reader; a whisper the steel one.
 *
 *  A `memo`: a new message renders only its own line, so every prop must keep its identity.
 *  Off screen, the line is neither laid out nor painted (`content-visibility`).
 *
 *  Example: `<ChatMessageRow message={message} continued={false} people={people} viewerNames={['Ana', 'ana']} face={null} />` */
export const ChatMessageRow = memo(function ChatMessageRow(
  props: ChatMessageRowProps,
): React.JSX.Element {
  const { message, people } = props;
  const { event } = message;
  const mine = event.fromUserId === people.viewerId;
  const mentioned =
    !mine &&
    (mentionsAny(event.text, props.viewerNames) || repliesToViewer(event, people.viewerId));
  const whispered = whisperToOf(event) !== null;
  const spoken = event.speaker.kind !== 'self';
  const continued = props.continued && event.replyTo === null;
  return (
    <li
      data-message-id={event.messageId}
      onDoubleClick={replyOnDoubleClick(() => props.onReply(message))}
      className={cn(
        // The hover lights up fast and fades at the flash's pace.
        'group relative flex min-h-7 flex-col border-l-2 border-transparent px-2 transition-colors duration-700 [contain-intrinsic-size:auto_2.5rem] [content-visibility:auto] hover:bg-foreground/5 hover:duration-100 data-[flash]:bg-primary/20',
        continued ? 'pt-0.5' : 'pt-3',
        whispered && 'border-chart-2 bg-chart-2/5 hover:bg-chart-2/10',
        mentioned && 'border-primary bg-primary/5 hover:bg-primary/10',
      )}
    >
      {event.replyTo !== null && <ReplyQuote quoted={quotedOf(props.quoted, people)} />}
      <div className="flex gap-2.5">
        <span className="flex w-7 shrink-0 justify-center">
          {!continued && <ChatVoiceAvatar event={event} people={people} face={props.face} />}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {!continued && <RowHeader event={event} people={people} mine={mine} />}
          {event.text !== '' && (
            <p
              className={cn(
                'text-sm break-words whitespace-pre-wrap text-foreground',
                spoken && 'font-display text-[17px] leading-snug italic',
              )}
            >
              <EmoteText text={event.text} customEmojis={event.customEmojis} />
            </p>
          )}
          {event.image !== null && (
            <ChatMessageImage image={event.image} authorName={chatVoiceNameOf(event, people)} />
          )}
          {mentioned && <span className="sr-only">{MENTION_MARK}</span>}
        </div>
      </div>
      <ReplyButton
        authorName={chatVoiceNameOf(event, people)}
        onReply={() => props.onReply(message)}
        className="absolute top-1 right-1"
      />
    </li>
  );
});

type RowPartProps = Readonly<{ event: ChatSentDto; people: ChatPeople }>;

/** The face of a message's voice: the token spoken as (its face from the grids open here, or its
 *  initials), or the author's avatar.
 *
 *  Example: `<ChatVoiceAvatar event={message.event} people={people} face={chatFaceOf(faces, message)} />` */
export function ChatVoiceAvatar({
  event,
  people,
  face,
}: RowPartProps & Pick<ChatMessageRowProps, 'face'>): React.JSX.Element {
  if (event.speaker.kind === 'token') {
    return <TokenMessageAvatar name={event.speaker.name} face={face} />;
  }
  if (event.speaker.kind === 'character') {
    return <TokenMessageAvatar name={event.speaker.name} face={null} />;
  }
  const author = people.identityOf(event.fromUserId);
  return (
    <UserAvatar name={author.name} color={author.color} avatarId={author.avatarId} size="sm" />
  );
}

function TokenMessageAvatar({
  name,
  face,
}: Readonly<{ name: string; face: ChatTokenFace | null }>): React.JSX.Element {
  return (
    <TokenFace
      initials={face?.initials ?? initialsOf(name)}
      imageAssetId={face?.imageAssetId ?? null}
      round={face?.frame === 'round'}
      framing={face?.framing ?? null}
      className="size-7 bg-muted font-display text-[11px] text-foreground"
    />
  );
}

function RowHeader({ event, people, mine }: RowPartProps & Readonly<{ mine: boolean }>) {
  const whisperTo = whisperToOf(event);
  return (
    <div className="flex flex-wrap items-baseline gap-x-2">
      <SpeakerName event={event} people={people} mine={mine} />
      {whisperTo !== null && (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-chart-2">
          <LockIcon aria-hidden="true" className="size-2.5" />
          {whisperMark(mine ? people.nameOf(whisperTo) : null)}
        </span>
      )}
      <time dateTime={event.at} className="text-[11px] text-muted-foreground tabular-nums">
        {formatClockTime(event.at)}
      </time>
    </div>
  );
}

function SpeakerName({ event, people, mine }: RowPartProps & Readonly<{ mine: boolean }>) {
  const author = people.nameOf(event.fromUserId);
  if (event.speaker.kind === 'self') {
    return (
      <ProfileCardTrigger
        userId={event.fromUserId}
        name={author}
        className={cn('text-[13px] font-semibold', mine ? 'text-primary' : 'text-foreground')}
      />
    );
  }
  const npc = people.memberOf(event.fromUserId)?.role === 'master';
  return (
    <>
      <span className="font-display text-[17px] font-semibold text-primary italic">
        {event.speaker.name}
      </span>
      <span className="text-[11px] text-muted-foreground">{npc ? `NPC · ${author}` : author}</span>
    </>
  );
}

/** The name a message speaks with: the token's or character's, or its author's.
 *
 *  Example: `chatVoiceNameOf(message.event, people) // 'Lyra'` */
export function chatVoiceNameOf(event: ChatSentDto, people: ChatPeople): string {
  return spokenNameOf(event.speaker) ?? people.nameOf(event.fromUserId);
}

function quotedOf(quoted: ChatMessage | null, people: ChatPeople): QuotedMessage | null {
  if (quoted === null) return null;
  const { messageId, text } = quoted.event;
  return { messageId, authorName: chatVoiceNameOf(quoted.event, people), text };
}

function whisperToOf(event: ChatSentDto): string | null {
  return event.channel.kind === 'table' ? event.channel.whisperTo : null;
}
