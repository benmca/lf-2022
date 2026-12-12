#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.10"
# dependencies = ["mutagen", "pyyaml"]
# ///
# Run with: uv run update_mp3_metadata.py  (uv provides the deps; no venv needed)
import os
import re
import glob
import yaml
from pathlib import Path
from mutagen.mp3 import MP3

def get_mp3_duration_size(mp3_path):
    """Get duration in MM:SS format and size in bytes of an MP3 file."""
    try:
        audio = MP3(mp3_path)
        total_seconds = int(round(audio.info.length))
        minutes = total_seconds // 60
        seconds = total_seconds % 60
        return {
            'duration': f"{minutes}:{seconds:02d}",
            'length': os.path.getsize(mp3_path)
        }
    except Exception as e:
        print(f"Error processing {mp3_path}: {e}")
        return None

def update_front_matter(file_path, mp3_data):
    """Update the front matter of a markdown file with MP3 metadata."""
    with open(file_path, 'r') as f:
        content = f.read()
    
    # Split content into front matter and the rest
    parts = re.split(r'^---\s*$', content, 2, flags=re.MULTILINE)
    if len(parts) < 3:
        print(f"Could not find valid front matter in {file_path}")
        return False
    
    # Parse YAML front matter
    try:
        front_matter = yaml.safe_load(parts[1])
    except yaml.YAMLError as e:
        print(f"Error parsing YAML in {file_path}: {e}")
        return False
    
    # Check if this is a break post
    is_break_post = '2025.05.break' in front_matter.get('tags', [])
    if is_break_post:
        # Get the post number from the filename
        post_number = os.path.splitext(os.path.basename(file_path))[0]
        if post_number.isdigit():
            # Calculate the corresponding post number from 365 posts ago
            original_post_number = str(int(post_number) - 365)
            # Update the front matter to show it's using the break post
            front_matter['break_post'] = True
            front_matter['original_post_number'] = original_post_number
            
            # Update the MP3 data with the original post number
            mp3_data['break_post'] = True
            mp3_data['original_post_number'] = original_post_number
    
    # Skip the write when nothing changed, so mtimes stay put and the
    # Eleventy watcher / --incremental don't see ~1000 touched files
    if all(front_matter.get(k) == v for k, v in mp3_data.items()):
        return None

    # Update with MP3 data
    front_matter.update(mp3_data)
    
    # Reconstruct the file content
    updated_content = f"---\n{yaml.dump(front_matter, default_flow_style=False, sort_keys=False)}---{parts[2]}"
    
    # Write back to file
    with open(file_path, 'w') as f:
        f.write(updated_content)
    
    return True

def process_minutes():
    # Set up paths
    base_dir = Path(__file__).parent
    posts_dir = base_dir / 'posts' / '1min'
    snd_dir = base_dir / 'snd' / '1min'
    
    # Find all markdown files
    md_files = list(posts_dir.glob('*.md'))
    
    for md_file in md_files:
        # Extract post number from filename
        post_number = md_file.stem
        if not post_number.isdigit():
            print(f"Skipping non-numeric filename: {md_file}")
            continue
        
        # Read and clean the file content
        with open(md_file, 'r') as f:
            content = f.read()
            # Remove tabs and normalize whitespace
            content = content.replace('\t', ' ')
            
            # Split into front matter and content
            parts = re.split(r'^---\s*$', content, 2, flags=re.MULTILINE)
            if len(parts) < 3:
                print(f"No valid front matter found in {md_file}")
                continue
                
            # Clean up the front matter
            front_matter_str = parts[1].strip()
            try:
                front_matter = yaml.safe_load(front_matter_str)
            except yaml.YAMLError as e:
                print(f"Error parsing YAML in {md_file}: {e}")
                continue
                
            # Check if this is a break post
            is_break_post = '2025.05.break' in front_matter.get('tags', [])
            if is_break_post:
                # Use the post from 365 days ago
                original_post_number = str(int(post_number) - 365)
                mp3_file = snd_dir / f"{original_post_number}.mp3"
                if not mp3_file.exists():
                    print(f"No matching MP3 found for break post {md_file}")
                    continue
            else:
                # Regular post
                mp3_file = snd_dir / f"{post_number}.mp3"
                if not mp3_file.exists():
                    print(f"No matching MP3 found for {md_file}")
                    continue
        
        # Get MP3 metadata
        mp3_data = get_mp3_duration_size(mp3_file)
        if not mp3_data:
            continue
        
        # Update the markdown file (None = already up to date)
        result = update_front_matter(md_file, mp3_data)
        if result:
            print(f"Updated {md_file}: duration={mp3_data['duration']}, size={mp3_data['length']} bytes")
        elif result is False:
            print(f"Failed to update {md_file}")

if __name__ == "__main__":
    process_minutes()
