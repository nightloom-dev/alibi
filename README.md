# Alibi

*Two vans left with two cases that look the same from behind. Alibi says which one took which, and only when the evidence leaves one answer.*

> **Live:** https://alibi-dock.vercel.app · **Demo video:** https://youtu.be/m03pM17FZQI

![The Alibi page: “Do not recall the north van”, and the two vans with their doors open, the circle case in the north one and the stripes case in the south one](docs/screen.png)

Smear one flash photo badly enough, hand every photo to one careful prompt, and it says "do not recall" **10 times out of 10**. The evidence at that moment still allows both answers. **Alibi** reads the same photos with the same model and says **hold**.¹

- **Claude reads, arithmetic decides.** The model sees one photo per request and reports what is in it: a sticker, a clock, a gate. It is never asked which van. Plain code tries every story the readings allow.
- **It knows when not to answer.** If two stories fit the photos, the doors stay shut and the page names the next check to make. A memory is shown, but never counted as evidence.
- **Every firm answer is tested against the truth.** 20,000 random venues are played out first, then the solver gets only what two cameras would have caught. No firm verdict may be false, and the true story may never be thrown away.
- **Not just for vans.** Parcels, lab samples, luggage: wherever two cameras with different clocks watched two things that look alike, the question is the same.

¹ <sub>The same prompt is right in all 40 of its other recorded runs. [The full comparison](#results) is below, with what we do not know about this failure.</sub>

Built for HackOrbit 2027, Problem 04 (*Which van took the case?*).

## Try it in a minute

Nothing to install and no key needed: https://alibi-dock.vercel.app

1. The page opens on the answer. Press **Take the flash away**: the doors shut, because two stories fit the photos.
2. Press **Add the flash check**. Both cameras see one flash, the clocks line up, and one story falls apart.
3. Under **How it knows**, switch the flash photo to **Heavy blur**. The answer goes back to hold.
4. Open **Second venue**. The seconds are the same, the stickers are not, and the van has to come back.
5. Open **Your own case** and change the times, the stickers or the limits.

## The problem

One case holds a projector, the other a sound mixer. Only a sticker tells them apart, and only the camera at the desk ever sees it. At the dock a second camera catches two plain backs, on a clock that runs 5 to 7 seconds ahead. On the way one porter may have passed the other. The north van is already on the road and needs the projector. A volunteer thinks it got the mixer.

Two stories can fit the same photos. So the useful question is which observation rules one of them out, and what to do until there is one.

![Before the flash: “Hold. Do not recall the north van yet”, both vans shut, each marked “circle or stripes”, and a flash lamp between them](docs/hold.png)

## How it works

```text
photo ──> model call, this photo only ──> what it shows ──┐
photo ──> model call, this photo only ──> what it shows ──┼──> every clock offset × both orders ──> verdict
photo ──> model call, this photo only ──> what it shows ──┘               plain code
```

1. **The model reads, one photo per request.** The route takes one picture and nothing else: no file name, no other photo, no story, no volunteer. Back come the sticker, the gate and every second the digits allow. Flash photos are read three times and the answers are merged, so one overconfident reading cannot narrow the clocks.
2. **Code tries every story.** Each clock offset that is still possible, with both orders at the gates. A story is dropped only when a walk in it breaks the limits of the corridor (4 to 11 seconds), or when the driver has read another sticker.
3. **The verdict is firm only if every story that is left puts the same case on the van.** If they differ, the answer is HOLD and the next check to make. If none is left, it is CONFLICT: the readings contradict each other.

The volunteer's words are shown next to the result. The solver has no input for them.

![The same photos as two films of the corridor: in one nobody overtook, in the other the stripes are ruled out because in 2 seconds they only get halfway](docs/stories.png)

![How it knows: six photos with what was read from each, camera B set 7 seconds ahead, 6 seconds of walking for the circle, which fits, and 2 for the stripes, which is too fast](docs/proof.png)

One consequence: **clocks can rule an overtake out, but never prove one.** Whenever an overtake fits the times, the plain order fits too. Only a sticker read at the van can prove it, so the page also takes the driver's answer.

## Results

Recorded with Claude Opus 5.6 on 1 January 2027, 22:54 UTC. Only the model's answers are stored: the page works out every verdict from them again.

| Moment | Stickers at the desk | Flash as read, A and B | B is ahead by | Alibi | One prompt, 10 runs |
|---|---|---|---|---|---|
| First venue, before the flash | circle, stripes | none yet | 5, 6 or 7 s | HOLD | 10 right |
| First venue, sharp flash | circle, stripes | 16:03:00, 16:03:07 | 7 s | DO NOT RECALL | 10 right |
| First venue, blurred flash | circle, stripes | 16:03:00, 16:03:06 or 07 | 6 or 7 s | DO NOT RECALL | 10 right |
| First venue, heavy blur | circle, stripes | 16:03:00, 16:03:05, 06 or 07 | 5, 6 or 7 s | HOLD | **0 right** |
| Second venue, before the flash | diamond, triangle | none yet | 5, 6 or 7 s | HOLD | not recorded |
| Second venue, sharp flash | diamond, triangle | 16:06:00, 16:06:07 | 7 s | RECALL | 10 right |

- **The blurred flash is enough.** At 6 s the stripes would have had 3 seconds for the walk to the north gate, at 7 s only 2. The exact walking times stay open, the van does not.
- **The second venue repeats the same seconds on purpose.** Only the stickers and their order change, and the verdict flips.

**Against one prompt.** The baseline is the same model with every photo, every rule, the volunteer marked as unsure, and the instruction to check both orders at every offset. It is good at this: 40 of 50 runs right, no sticker invented at the dock, and right walking times in all 20 runs that gave them. It fails on the heavy blur. Asked in one prompt, it left out one of the three overlaid digits: all ten explanations read 6 or 7 and drop the 5, so it lets the van drive on where the evidence only allows waiting. Shown that photo alone, the same model listed 5, 6 and 7 in 10 readings of 10. We have not established why: the single prompt has more to do and is worded differently, and another wording may do better.

**How well it reads.** 14 pictures, 10 readings each, counted against what was drawn. The sticker, or that there is none to see: 140 of 140. Every second the picture allows and no other: 140 of 140. A sticker named in a picture that shows none: 0 of 100. The four stills from the problem statement, checked locally: 40 of 40. Those are not ours to publish, so they are not in this repository.

**Without a piece of evidence.** Three switches on the page feed the same solver damaged input. Bold is wrong.

| Switch | First venue, before and after the flash | Second venue, before and after the flash |
|---|---|---|
| Ignore the stickers | HOLD, HOLD | HOLD, HOLD |
| Ignore the clocks | HOLD, HOLD | HOLD, HOLD |
| Believe the volunteer | **RECALL**, CONFLICT | **DO NOT RECALL**, CONFLICT |

Without stickers or clocks the answer is lost, but not wrong. Before the flash, believing the volunteer turns a van with the right case around at the first venue and lets a van with the wrong case go at the second. After it, the volunteer contradicts the clocks.

## Run it

Requires Node 22.18 or newer.

```bash
npm ci
npm run dev                  # http://localhost:3000
```

Everything recorded works without a key. So does **Your own case**: change the times, the stickers or the limits, and the stills are drawn again. A key is needed only to read photos live, yours included: copy `.env.example` to `.env.local`, set `ANTHROPIC_API_KEY` and give the key a spending limit. Any reading can also be set by hand.

```bash
npm test                     # solver, 20,000 random venues, isolation, routes, recorded runs
npm run typecheck
npm run record -- --check    # 40 paid calls, writes nothing
npm run record               # records everything again, about $4
```

The random test plays a true story first, then shows the solver only what two cameras would have caught of it. Every firm verdict has to be true, and the true story has to be among those left. The recordings are tied to the exact pictures, prompts and model by a hash, and the tests fail if one of them changes without a new recording.

## Where things are

```text
lib/core                   the solver: plain TypeScript, no network, no model
lib/llm                    prompts, model client, request checks, input hash
lib/scenarios.ts           both venues as data
lib/frames.ts              draws the camera stills from that data
lib/recorded.ts            counts the recordings
lib/explain.ts             every sentence about a verdict, built from the solution
lib/own.ts                 a case of your own
lib/live.ts                live readings: one request per photo, uploads lose their metadata
lib/state.ts, components   the page
app/api                    inspect-frame: one photo; naive: the one-prompt baseline
fixtures                   recorded model answers, never edited by hand
scripts                    draw the stills, record the model
```

## Limits

- The verdict is right if the readings are right and the conditions hold: exactly two cases, one constant clock offset, the same walking limits for both, nobody moved a sticker.
- The stills are drawn, and the long exposure is simulated. Reading real security footage was not measured.
- If the model loses the true second of a smeared clock, a firm verdict can be wrong. That is why the flash is read three times.
- The driver's answer is taken as a fact. The volunteer's words never are.
- Isolation ends at the request: the call that reads a dock photo carries nothing from the desk camera, but it is the same model.

## Credits

| What | License |
|---|---|
| Claude Opus 5.6 (`claude-opus-5-6`) through the Anthropic API | Commercial API |
| Next.js 16, React 19, zod 4 | MIT |
| Anthropic TypeScript SDK, TypeScript | Apache-2.0 |
| sharp, only to save the stills as PNG | Apache-2.0, bundles libvips (LGPL-3.0) |
| Barlow and Barlow Condensed, the page | SIL OFL 1.1 |
| DejaVu Sans Mono and Noto Sans, lettering in the stills | Bitstream Vera license, SIL OFL 1.1 |
| Camera stills, the loading dock and the corridor model | Our own drawings and renders, MIT |

The premise and the numbers of the first venue come from the HackOrbit 2027 Problem 04 brief.

**Shared with [Tacit](https://github.com/nightloom-dev/tacit), our other entry in this hackathon:** the model client and the request checks (`lib/llm/client.ts`, `lib/llm/http.ts`), the retry and parallel helpers in `scripts/record.ts`, the stand-in for the provider in `test/api.test.ts`, and the config files. Here they were changed to carry pictures. The solver, the prompts, the stills and the page were written for Alibi.

**AI tools.** Claude Code wrote the code, the tests, the stills and the 3D renders from the team's specification. In the product Claude Opus 5.6 reads the photos and plays the one-prompt baseline. Times, routes and verdicts are plain code.

Licensed under the [MIT License](./LICENSE).
