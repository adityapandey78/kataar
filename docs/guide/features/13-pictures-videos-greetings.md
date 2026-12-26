# Pictures, videos and greetings

Organizers want a poster, a picture beside each performer, a short video of last year, and sometimes a greeting that the singer films on a phone. All of these are **files from people we do not know**. This chapter shows how
such a file gets onto a page without slowing down a sale, and without carrying anything dangerous to Asha's browser.

## What people see

**A poster.** The organizer of Rang Bhavan drops a photo into the form. A bar fills up. "We are checking your picture" stands there for a moment, then the poster is there. A file that is no picture is refused with one
sentence that says why.

**A video.** The same with an MP4 of at most 60 seconds and 200 MB. It takes longer, and the organizer can go on typing meanwhile.

**A greeting.**

1. The organizer chooses Zoya Mirani under "Who should send a greeting?", and gets a link. They send it to her themselves, in whatever chat they use.
2. Zoya opens the link on her phone. She needs no account. The page says what it is for: "Midnight Qawwali, at Rang Bhavan".
3. She films or chooses a video, and sends it. The page thanks her.
4. The organizer watches it and presses "Show it". Only now do buyers see it.

## The idea in one picture

The picture is the point of this chapter: **the file never goes through the API.** The API only hands out permission slips and takes notes.

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant P as Private storage
  participant W as Worker
  participant O as Open storage
  B->>A: 1. I have a JPEG of 3 MB
  A-->>B: An id, and an address signed for 10 minutes
  B->>P: 2. The file itself
  B->>A: 3. It is there
  A->>A: Status: checking. A row in the queue
  W->>P: Read it, check it
  W->>O: New files, drawn by us
  W->>P: Delete the original
  W->>W: Status: ready
  B->>A: Is it ready?
  A-->>B: Yes, and here are its addresses
```

A **worker** is a second process that does slow things in the background. The process that sells tickets is the API. They share the database and nothing else.

## How it works, step by step

### 1. Ask for an address

`POST /v1/pictures` with `{ type, bytes }`. `PicturesService` and `FilesService` in `apps/api/src/modules/media/services/files.service.ts` check three things: may this person change events, has the organization
room for one more file (5,000 pictures, 200 videos), and is the type allowed. Then they write a row with the status `waiting` and answer with a **signed address**.

A signed address is a web address with a signature in it. Whoever has it may do exactly one thing for a short time. The storage can check the signature by itself, without asking us. The real code is in
`apps/api/src/common/storage/media-storage.ts`:

```ts
async uploadAddress(kind: MediaKind, id: string, type: string, bytes: number) {
  const { client, uploads } = this.requireConnection();
  const headers = { 'content-type': type };
  const signed = await client.sign(`${uploads}/${id}?X-Amz-Expires=${UPLOAD_SECONDS[kind]}`, {
    method: 'PUT',
    headers: { ...headers, 'content-length': String(bytes) },
    aws: { signQuery: true, allHeaders: true },
  });
  return { url: signed.url, headers };
}
```

(The return type is left out here.) The part to notice is `content-length`. The type and the exact size are part of what is signed. So an address for a JPEG of 3 MB cannot be used for a file of 3 GB: the storage refuses it. A picture has 10 minutes to arrive, a video one hour.

### 2. Send the file

The browser sends it with `PUT` to the private storage (`apps/web/src/common/services/send-file.ts`). "Private" means that nobody can open a file there with a link. For production we chose Cloudflare R2, on a
laptop it is SeaweedFS. Both speak the same language as Amazon S3, so there is one way through the code.

### 3. Say that it is there

`POST /v1/pictures/:id/sent` changes the status from `waiting` to `checking` and makes the row in `media_queue` due now. Saying it twice changes nothing.

Why does the storage not tell us itself? We did not write down a reason. What the code gains: no third system has to reach us, and it is the same on a laptop. If the browser closes before it says "sent", the file is deleted after a day.

### 4. The worker checks

`apps/api/src/worker/services/file-queue.ts` takes one row at a time, with `FOR UPDATE SKIP LOCKED` (skip what another worker has in hand). It makes the row due again in 5 minutes instead of deleting it. So if this worker dies, another one
finds the row again.

**The first check is the first bytes.** Every kind of file begins with its own few bytes. The name and the type that the browser sent are only claims. From `apps/api/src/worker/domain/picture-type.ts`:

```ts
export const pictureTypeOf = (bytes: Uint8Array): PictureType | null => {
  if (starts(bytes, [0xff, 0xd8, 0xff])) {
    return PICTURE_TYPE.JPEG;
  }
  if (starts(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return PICTURE_TYPE.PNG;
  }
  return starts(bytes, RIFF) && starts(bytes, WEBP, 8) ? PICTURE_TYPE.WEBP : null;
};
```

An SVG is not in the list on purpose. It is a text file that may contain a program.

**The second check is the size when opened.** A small file can unfold into a giant picture. More than 40 million pixels are refused before anything is drawn.

### 5. The worker draws it again

This is the most important step. **We never publish the file that came in.** `apps/api/src/worker/helpers/draw-picture.ts` opens the picture and draws new ones: WebP at 320, 640 and 1,280 pixels, and one JPEG of 1,200 by 630 for links in chats.

A hidden program, a second file glued to the end, the place where the photo was taken: all of that stays behind, because only the colours of the dots go into the new file. We do not have to know every trick. We only have to be able to look at the picture.

Then the new files go to the open storage, the original is deleted, and the status is `ready`.

### 6. Use it, and let it go

An event can take a file only when it is `ready`. A file that nobody uses is deleted after a day. One that was taken off its event is deleted after one more hour, because pages that are open still show it.

Taking and deleting could meet: the worker deletes a file in the same moment in which an event takes it. Both lock the row of the file first. So one of them waits, and then sees what the other did.

### 7. Videos: the same way, with ffmpeg

`POST /v1/videos` has the same three steps. The checks are stricter, because a video is a much more complicated file. `ffmpeg` is the well-known free program that reads and writes videos. `ffprobe` comes with it and says what is in one.

- **What gets in:** MP4, MOV or WebM, less than 61 seconds, judged by the first bytes and by `ffprobe`.
- **What comes out:** one MP4 in 720p with at most 30 pictures a second, and one still picture. The date, the place and the name of the phone are left out.
- **How it runs** (`apps/api/src/worker/helpers/make-video.ts` and `apps/api/src/worker/helpers/run-program.ts`): never through a shell. We hand it none of our settings or keys. It is told to open files only, and no addresses. It has the lowest priority, at most 1,000 MB of memory, and
  10 minutes.

"Files only" closes a real door. Some video formats are lists of addresses, and a program that follows them would open an address inside our network for a stranger.

Videos have a queue of their own, so that a poster never waits behind a video. In both queues the organizations take turns: whoever was served longest ago is next.

### 8. A greeting by link

`POST /v1/events/:id/greetings` answers with a link once. The secret in it is made in `apps/api/src/modules/greetings/domain/greeting-link.ts`:

```ts
export const createToken = (orgId: string): string =>
  Buffer.concat([
    Buffer.from(orgId.replaceAll('-', ''), 'hex'),
    randomBytes(SECRET_BYTES),
  ]).toString('base64url');
// ...
export const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');
```

Two things are in the token: which organization it belongs to, and 32 random bytes. The database keeps only the **hash**, a fingerprint from which nobody can get back to the token. If somebody steals the table, they still have no link.

Why the organization? Our database shows rows only to a request that says which organization it is for. Zoya has no account, so the link has to say it. It gives nothing away and opens nothing by itself: without the right 32 bytes there is no row to find.

The link is good for one video, seven days, ten tries, and 20 files an hour from one internet address. A file that we cannot use does not use the link up. After that the video goes the same way as every other. Three things are special:

- **The performer never gets the address of the finished video.** Otherwise she could share it before the organizer said yes. The file is published under a second random id, and only the organizer is told.
- **One file, one use.** An organizer cannot take a greeting and use it as the video of the event. Zoya was asked for a greeting, and nothing else.
- **It leaves with her.** Whoever is taken off the list of performers takes the greeting and the link along, in the same transaction.

## The data

| Table | Columns that matter | Why |
|---|---|---|
| `media_files` | `kind`, `status`, `problem`, `width`, `height`, `seconds`, `published_as` | One row for each file. The file itself is in the storage |
| `media_queue`, `video_queue` | `file_id`, `due_at`, `tries`, `taken_at` | What the worker has to do, and when. Only ids, no names |
| `event_people` | `kind`, `name`, `role`, a picture, a link for sponsors | Performers and sponsors. An entry keeps its id, so a greeting can belong to it |
| `event_greetings` | `person_id`, `token_hash`, `link_expires_at`, `tries`, `file_id`, `shown_at` | One row for each link. `shown_at` is empty until the organizer says yes |
| `events` | `poster_id`, `video_id`, `video_words`, `performer_names` | What the page shows. The names are written here too, so that Explore can search them without reading `event_people` |

The states of a file:

| Status | Meaning |
|---|---|
| `waiting` | An address was given out. Nothing is there yet, as far as we know |
| `checking` | It is there. The worker has it, or will |
| `ready` | Drawn again and published |
| `refused` | Not usable. `problem` says why: `not_a_picture`, `too_long`, ... |
| `removed` | Taken down. Nobody can use it again |

Files have fixed names under their id and are never overwritten. So a browser may keep them for a year. A new poster is a new id, and so a new address.

## What can go wrong, and what happens then

| Problem | What Kataar does | Where |
|---|---|---|
| Somebody renames a program to `poster.jpg` | The first bytes are wrong: `refused` | `apps/api/src/worker/domain/picture-type.ts` |
| The sender says "this file is packed", and it would unfold to a thousand times its size | It is not opened | `readUpload` in `apps/api/src/common/storage/media-storage.ts` |
| A picture is small as a file and giant when opened | Refused above 40 million pixels | `apps/api/src/worker/helpers/draw-picture.ts` |
| A video that keeps ffmpeg busy for hours | Ended after 10 minutes: `too_slow`. It is not tried again, and it uses a greeting's link up | `apps/api/src/worker/services/video-checker.ts` |
| The worker dies in the middle | The row is due again after 5 minutes (a video: 15). After eight tries the file is refused | `apps/api/src/worker/services/file-queue.ts` |
| One organizer sends hundreds of files | At most 10 pictures and 3 videos are being checked at once. The next gets `media.still_checking`, and others have their turn in between | `RULES` in `FilesService` |
| The storage is down | Tickets are sold as before. Under every picture lies a poster that we draw, with the name of the event on it | The store sends `poster: null`, or the picture just does not load |
| No worker has `ffmpeg` | `POST /v1/videos` answers 503 before anybody sends 200 MB. Pictures work | `apps/api/src/modules/media/services/videos.service.ts` |
| Two videos are sent through one link at the same moment | The row of the greeting is locked. One counts | `withGreeting` in `GreetingLinksService` |
| Somebody without a link tries many | "This link does not work". That is not counted against anybody, so a performer behind the same address is not locked out | `requestUpload` |
| The link ends up in our traces (records of what each request did) | It does not: requests to these addresses are left out | `apps/api/src/common/http/secret-paths.ts` |
| A picture must go at once | An operator takes it down by command, everywhere that organizer shows it | `apps/api/src/modules/catalog/services/moderation.service.ts` |

## Why this way, and not the popular other way

### Uploading through the API

Most tutorials do it: the browser sends the file to your server, and the server passes it on.

- **What is good about it:** one request, one place for all checks, and no signed addresses to explain.
- **Why not:** the API is the process that sells tickets. Ten organizers with videos of 200 MB from slow phones would hold ten connections open for minutes, and take memory and network from it, perhaps at 8 pm when a sale
  opens. With a signed address the API answers in a moment and never sees one byte of the file.
- **When we would:** for small files in an internal tool, where nothing important runs beside it.

### Trusting the type of the file

The browser says `image/jpeg`. Why not believe it, or look at the ending of the name?

- **What is good about it:** no work at all.
- **Why not:** the sender writes both. A file called `.jpg` can be a web page with a program in it. If we served it from our own address, that program would run as if it were ours. So we look at the bytes, we draw the picture
  again, and we serve pictures from an address of their own that has no cookies. Each of the three would help alone.
- **When we would:** never for files from outside.

### A video service

Services such as Cloudflare Stream take a video and give back a player.

- **What is good about it:** no `ffmpeg`, no dangerous files on our machines, several qualities, and it grows by itself.
- **Why not now:** it costs money for each minute, and it is a second place where files live and have to be deleted. Our videos are one minute long. In 720p such a minute is at most 20 MB, so several qualities bring little.
- **When we would:** when videos wait longer than ten minutes. That is written down as the limit (`docs/decisions/phase-5.5.md`, D9), and by our measurement it happens when about 40 videos arrive together.

Measured on a laptop (Apple M4 Pro, busy with other work), a file of 60 seconds each: 1080p from a phone 15 seconds, 1080p with 60 pictures a second and HDR 41 seconds, 4K 125 seconds, with at most 270 MB of memory
(`docs/benchmarks/phase-5.5.md`). A server has not been measured and will be slower.

### Converting in the browser

- **What is good about it:** the phone does the work, and less has to be sent.
- **Why not:** no phone does it well. And we would have to check the result anyway, because the sender controls the browser.

### An account for performers

- **What is good about it:** we would know who sends.
- **Why not:** we decided that a performer needs no account, and did not write down more than that. What the code gains: nothing to sign up for on a phone, and no kind of user who exists for one video. The link is good for one thing, and the organizer looks at the video before buyers do.

## Limits today

- **Nobody looks at what is on a picture or in a video.** We check that it is a harmless file, not that it is a decent one. Visitors can report an event, and an operator takes files down by hand.
- `ffmpeg` runs in the same worker that sends the mails, as the same user. The limits above make a hole in it less likely to matter, not harmless. Before the first real sale it should get a worker of its own, in a closed container, with its own user and hardly any network. That is written down as open
  (`docs/decisions/phase-5.5.md`, D9).
- An upload that breaks off begins from the start. For 200 MB on a train that is annoying.
- One worker makes one video at a time.
- Before the organizer says yes, a finished greeting has an address that nobody knows. But whoever had it could open it without signing in.
- The player and the page for greetings were tested in Chrome. Safari, Firefox and a real phone are not checked yet.
- Captions are plain text below the video, not on it.

## Questions you may be asked

**1. How does a file get from the browser to the page?**
The API gives the browser a signed address. The browser sends the file straight to private storage and tells us that it is there. A worker checks it, draws it again, puts the new files into open storage and deletes the
original. Then the event may use it.

**2. What is a signed address, and what stops people from abusing it?**
It is a web address with a signature that the storage can check without us. Ours is for one id, one type, one exact size, and ten minutes. With it somebody can put that one file there. They cannot read anything, and they cannot send something bigger.

**3. Why draw the picture again? You checked it already.**
Because a check only finds what it looks for. A file can be a perfect JPEG and still have something hidden behind the picture, or the address of somebody's home in its notes. When we draw it again, only the dots survive.

**4. Why not check in the API while the user waits?**
Opening a picture takes processor time and memory, and a video takes up to minutes. In the API that would be taken from people who buy tickets. In the worker it can be slow, and it can even crash, and no sale notices.

**5. How do you run a program like ffmpeg on a file from a stranger?**
With as little trust as possible. No shell, so a file name cannot become a command. We hand it no settings and no keys. It is told to read files only, no addresses. It has limits on time, on memory and on the size of what it writes. And the first bytes decide which
reader it may use. What is still missing is a closed container of its own, and that is on our list before launch.

**6. How does a performer without an account send something safely?**
The link holds 32 random bytes, so nobody guesses it. We store only its hash. It works for one video and seven days. And nothing that comes through it is public before the organizer has watched it.

**7. The worker crashes after it published the files and before it said "ready". What now?**
The row in the queue is still there and is due again some minutes later. The next worker does the whole thing once more and writes the same file names again. The status is only `ready` when everything is there, so nobody ever sees half a picture.

**8. How do you delete files that nobody needs, without deleting one that somebody just took?**
Deleting is a row in the queue as well, due later. Before the worker deletes, it locks the row of the file and asks who uses it. An event that takes the file locks the same row. So either the event is first and the worker finds it in use, or the worker
is first and the event is told that the file is gone.

## Read the code in this order

1. `apps/api/src/modules/media/controllers/pictures.controller.ts`: the three requests.
2. `apps/api/src/modules/media/services/files.service.ts`: the life of a file, from `waiting` to `removed`.
3. `apps/api/src/common/storage/media-storage.ts`: the signed address, and how carefully an upload is read.
4. `apps/web/src/common/services/send-file.ts`: the browser's side.
5. `apps/api/src/worker/services/file-queue.ts`: taking turns, trying again, deleting.
6. `apps/api/src/worker/helpers/draw-picture.ts`: a picture is drawn again.
7. `apps/api/src/worker/helpers/make-video.ts` and `apps/api/src/worker/helpers/run-program.ts`: the same for a video, with every limit.
8. `apps/api/src/modules/greetings/domain/greeting-link.ts`: the token, and when a link works.
9. `apps/api/src/modules/greetings/services/greeting-links.service.ts`: what somebody without an account may do.
10. `apps/api/test/pictures.e2e.test.ts` and `apps/api/test/greetings.e2e.test.ts`: the attacks, as tests.
