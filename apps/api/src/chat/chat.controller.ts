import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  type MessageEvent,
  RequestMethod,
  Sse,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Observable } from 'rxjs';
import { z } from 'zod';
import { chatRequestSchema } from './chat-request.js';
import { ChatService } from './chat.service.js';

@Controller('chat')
@UseGuards(ThrottlerGuard)
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  /** POST, so that the conversation stays out of the URL and the logs. */
  @Sse('', { method: RequestMethod.POST })
  @HttpCode(200)
  reply(@Body() body: unknown): Observable<MessageEvent> {
    const request = chatRequestSchema.safeParse(body);
    if (!request.success) throw new BadRequestException(z.prettifyError(request.error));

    return new Observable((subscriber) => {
      const controller = new AbortController();
      void this.chat
        .reply(request.data, (event) => subscriber.next({ data: event }), controller.signal)
        .then(() => subscriber.complete());
      // Also runs when the reader leaves, which stops the paid request.
      return () => controller.abort();
    });
  }
}
