# Writing posts

How to write blog posts and minutes for listenfaster.com, and every formatting feature the site supports. To see each feature rendered, run `./serve-fast.sh` and open <http://localhost:8080/main/style-guide/> (source: `style-guide.md`).

The site uses [Tufte CSS](https://edwardtufte.github.io/tufte-css/): body text sits in a narrow column, the right margin holds notes and captions, and headings divide a post into sections.

## Where posts live

**Blog posts** go in `posts/`. The file name becomes the URL (`posts/My Post.md` → `/main/my-post/`).

```yaml
---
title: What have I learned from Minutes
date: 2026-01-08
tags: blog            # "blog" puts it in the blog menu; add others for tag pages
layout: post.njk
bgImg: /img/default-bg.jpg   # optional; any other image is shown at the top of the post
---
```

**Minutes** go in `posts/1min/{number}.md`, numbered to match `postnumber`. The audio (`snd/1min/{number}.mp3`) and picture (`img/1min/{number}.png`) are found from the number. `duration` and `length` are filled in by `uv run update_mp3_metadata.py`; leave them out when you write the post.

```yaml
---
title: December 11, 2026
date: 2026-12-11
tags:
- 1min
- guitar
layout: minute.njk
postnumber: 1024
---
```

## Headings

Use `#` for a section heading and `##` for a subheading. Each `#` starts a new section of the post. The post's title comes from `title:` in the front matter, so `#` in the body is the top heading you write. `###` and deeper aren't part of the design.

## Pictures

A markdown image on its own line becomes a figure in the text column. Clicking it opens the full-size image in a new tab.

```markdown
![Piano setup](/main/img/perotin-piano.jpg)
```

For a caption, use the `figure` shortcode on a line of its own:

```
{% figure "/main/img/piano.jpg", "Caption, shown in the margin beside the picture" %}
{% figure "/main/img/wide.jpg", "Caption, shown under the picture", "fullwidth" %}
```

`fullwidth` spans most of the page: use it for wide pictures such as panoramas or scores. Captions are plain text: markdown inside a caption shows as typed (HTML such as `<em>` works).

Image paths start with `/main/` (the site lives under `listenfaster.com/main/`).

## Sidenotes and margin notes

A **sidenote** is a numbered note in the right margin, next to the line it's attached to. A **margin note** is the same without the number. Put either one right where the reference belongs, inside the paragraph:

```
I tuned down a whole step{% sidenote %}Easier on the left hand, and it suits the [Ebow](https://ebow.com).{% endsidenote %} for the last piece.

Recorded at the Chapel.{% marginnote %}Seattle, October 2022.{% endmarginnote %}
```

- Markdown works inside notes (links, *italics*, **bold**).
- Keep the note inside its paragraph, with no blank lines inside the note: a blank line ends the paragraph and breaks the note.
- Sidenotes number themselves, in order down the page.
- On phones, notes fold away: readers tap the number (sidenote) or ⊕ (margin note) to open them.

## Audio and video

```
{% audioPlayer "/main/snd/_chapel/a.mp3" %}
```

adds a plain audio player. A YouTube embed (`<iframe …>` pasted from YouTube's Share → Embed) fits itself to the text column at 16:9.

## Tags

Tags in the front matter link the post to a tag page (`/main/tags/{tag}/`) and show in the margin beside the post. `blog`, `1min` and `repost` are working tags that don't get tag pages. `python tagmgr.py posts/1min/*.md --process` adds implied tags (for example `op-1` → `te` → `olallan`).
