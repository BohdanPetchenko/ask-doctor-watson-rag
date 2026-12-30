# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Readers of the Sherlock Holmes stories who want to look something up or settle a question about a case,
and who like to see the original lines. They read English, usually at a desk, sometimes on a phone.

Secondary: people who judge the project as a portfolio piece, from a short video or by running it locally.

## Product Purpose

A chat with Dr. Watson about the 4 novels and 56 stories. It answers briefly in his voice and shows the
passages it relied on. It succeeds when a reader gets the right answer and can check it against the text.

## Positioning

Every quote shown has been checked by code to appear word for word in the stories. Watson says that he
does not know instead of guessing, and declines questions about anything else.

## Operating Context

One conversation at a time. A question is followed by 1 to 10 seconds of waiting, then the answer is
streamed, then its quotes appear. A follow-up is rewritten into a full question and the page shows how it
was understood.

## Capabilities and Constraints

- Answers have one to five sentences and usually one to five quotes. A quote is one or two sentences.
- A source is the title of a story, plus the chapter for a novel. There are no page numbers or links.
- Refusals and "I do not know" have no sources. That is a normal outcome, not an error.
- States: empty, waiting, writing, answered, answered without sources, quotes not verified, failed with
  a retry.
- The conversation is not saved. "New conversation" clears it.
- React, Tailwind CSS 4 and shadcn/ui components (Base UI) stay. The app runs locally, without accounts.

## Brand Commitments

Name: Doctor Watson. Watson speaks in the first person, courteous and understated, never a parody.

## Evidence on Hand

The full public-domain texts. No illustrations, photographs, testimonials or usage numbers: do not invent
any.

## Product Principles

1. The answer comes first, the evidence is one step away.
2. Never look more certain than the text allows.
3. Period character comes from Watson's voice and the texts, not from props that get in the way.
4. A follow-up should feel as easy as the first question.

## Accessibility & Inclusion

Works by keyboard and with a screen reader. Text contrast of at least WCAG AA. Respects reduced motion.
