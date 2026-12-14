---
title: Style guide
date: 2026-12-14
layout: post.njk
permalink: /style-guide/
# Kept out of every collection (blog menu, tag pages, feeds) and out of
# search engines: it's a reference page, not a post
eleventyExcludeFromCollections: true
noindex: true
comments: false
---
This page uses every writing feature the site supports, so you can see how each one renders and check them after a style change. How to write each one is in `WRITING.md` in the repository.

Body text sits in a narrow column, with the right margin kept free for notes. A sidenote is numbered and sits in the margin beside the line it belongs to.{% sidenote %}Like this one. Notes can hold *markdown*, such as [links](https://edwardtufte.github.io/tufte-css/).{% endsidenote %} A margin note is the same without a number.{% marginnote %}An unnumbered margin note, for an aside that doesn't need a reference mark.{% endmarginnote %} On a phone, both fold away behind a tappable number or ⊕.

# A section heading

A single `#` in markdown starts a new section, set as an italic heading. A second sidenote here continues the numbering on its own.{% sidenote %}Numbers count up through the whole page.{% endsidenote %}

## A subheading

A `##` gives a smaller italic heading within the section. Two levels are all Tufte's design uses.

- Lists sit in the text column
- with a little less width than paragraphs

A markdown image on its own line becomes a figure in the text column. Clicking it opens the full image in a new tab.

![Piano soundboard](/main/img/piano-soundboard.jpg)

# Figures with captions

The `figure` shortcode puts the caption in the margin beside the picture:

{% figure "/main/img/piano-soundboard.jpg", "A main-column figure. The caption sits in the margin, like a margin note." %}

Add `"fullwidth"` and the figure spans most of the page, with the caption underneath:

{% figure "/main/img/Permutations1.png", "A full-width figure, for wide pictures such as scores.", "fullwidth" %}

# Audio

{% audioPlayer "/main/snd/1min/1.mp3" %}

The `audioPlayer` shortcode adds a plain audio player for any MP3.
