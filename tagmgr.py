"""Add, remove or imply tags in the front matter of Markdown posts.

    python tagmgr.py posts/1min/*.md --add lines
    python tagmgr.py posts/1min/12.md posts/1min/13.md --remove sw
    python tagmgr.py posts/1min/*.md --process   # add implied tags

Reads every tag style the site uses, and writes it back the same way:
a block list (`tags:` then `- tag` lines, as in minutes), an inline list
(`tags: [a, b]`) or a single value (`tags: blog`). Files whose tags don't
change are left untouched.
"""

import argparse
import glob
import os
import re

# Tag -> tags it implies. Applied repeatedly, so op-1 -> te -> olallan.
IMPLIED = {
    'op-1': ['te'],
    'ep-133': ['te'],
    'thuja': ['csound'],
    'c4t': ['csound'],
    'te': ['olallan'],
    'csound': ['olallan'],
}

BLOCK_ITEM = re.compile(r"^(\s*)-\s+(.*?)\s*$")


def unquote(tag):
    return tag.strip().strip("'\"")


def read_tags(lines):
    """Find the tags in the front matter.

    Returns (start, end, style, indent, tags): lines[start:end] hold the
    tags, style is 'block', 'inline' or 'scalar'. None if there are none.
    """
    if not lines or lines[0].strip() != '---':
        return None
    for i in range(1, len(lines)):
        line = lines[i]
        if line.strip() == '---':
            return None
        if not line.startswith('tags:'):
            continue
        value = line[len('tags:'):].strip()
        if value.startswith('['):
            inner = value.strip('[]')
            tags = [unquote(t) for t in inner.split(',') if t.strip()]
            return i, i + 1, 'inline', '', tags
        if value:
            return i, i + 1, 'scalar', '', [unquote(value)]
        tags, indent, end = [], '', i + 1
        while end < len(lines):
            match = BLOCK_ITEM.match(lines[end])
            if not match:
                break
            indent = match.group(1)
            tags.append(unquote(match.group(2)))
            end += 1
        return i, end, 'block', indent, tags
    return None


def write_tags(style, indent, tags):
    if style == 'block':
        return ['tags:\n'] + [f"{indent}- {tag}\n" for tag in tags]
    if style == 'scalar' and len(tags) == 1:
        return [f"tags: {tags[0]}\n"]
    return ['tags: [' + ', '.join(f'"{tag}"' for tag in tags) + ']\n']


def add_implied(tags):
    tags = list(tags)
    changed = True
    while changed:
        changed = False
        for tag in list(tags):
            for implied in IMPLIED.get(tag, []):
                if implied not in tags:
                    tags.append(implied)
                    changed = True
    return tags


def modify_file(path, add=None, remove=None, process=False):
    with open(path) as f:
        lines = f.readlines()

    found = read_tags(lines)
    if found is None:
        print(f"No tags in the front matter of {path}. Skipping...")
        return
    start, end, style, indent, tags = found

    new_tags = list(tags)
    for tag in add or []:
        if tag not in new_tags:
            new_tags.append(tag)
    new_tags = [t for t in new_tags if t not in (remove or [])]
    if process:
        new_tags = add_implied(new_tags)

    if new_tags == tags:
        print(f"No change in {path}.")
        return

    lines[start:end] = write_tags(style, indent, new_tags)
    with open(path, 'w') as f:
        f.writelines(lines)
    print(f"Updated tags in {path}.")


def main():
    parser = argparse.ArgumentParser(description="Modify tags in Markdown files.")
    parser.add_argument("paths", nargs='+', help="Markdown files or wildcard pathspecs to modify.")
    parser.add_argument("--add", nargs='*', help="Tags to add.")
    parser.add_argument("--remove", nargs='*', help="Tags to remove.")
    parser.add_argument("--process", action="store_true",
                        help="Add implied tags (op-1/ep-133 -> te, thuja/c4t -> csound, te/csound -> olallan).")
    args = parser.parse_args()

    files = []
    for path in args.paths:
        if '*' in path or '?' in path:
            files.extend(glob.glob(path, recursive=True))
        else:
            files.append(path)
    if not files:
        print("No matching files found to process.")
        return

    for path in files:
        if not os.path.isfile(path):
            print(f"File not found or not a file: {path}. Skipping...")
            continue
        modify_file(path, add=args.add, remove=args.remove, process=args.process)


if __name__ == "__main__":
    main()
