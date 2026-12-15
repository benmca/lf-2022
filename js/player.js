// DOMContentLoaded, not load: load waits for every image on the page, which
// left the play button dead until artwork finished downloading
window.addEventListener('DOMContentLoaded', function() {
  (function(vWin) {
    'use strict';
    var vDoc = vWin.document,
      jsPlayer = vDoc.querySelector('.player-wrap');

    // HTML5 audio player + playlist controls
    if (jsPlayer) {
      jsPlayer = {
        wrap: jsPlayer,
        player: jsPlayer.querySelector('audio'),
        wrapList: (vDoc.querySelector('.playlist-wrap') || {}),
        // The list of minutes below the player on tag pages, if any
        pageList: (vDoc.querySelector('.minute-list') || {}),
        pageItems: {},
        currentTime: (jsPlayer.querySelector('.current-time') || {}),
        durationTime: (jsPlayer.querySelector('.duration-time') || {}),
        seekBar: (jsPlayer.querySelector('.seek-bar') || {
          style: {}
        }),
        bigPlayButton: (jsPlayer.querySelector('.big-play-button') || {
          style: {}
        }),
        bigPauseButton: (jsPlayer.querySelector('.big-pause-button') || {
          style: {}
        }),
        playButton: (jsPlayer.querySelector('.play-button') || {
          style: {}
        }),
        pauseButton: (jsPlayer.querySelector('.pause-button') || {
          style: {}
        }),
        prevButton: (jsPlayer.querySelector('.prev-button') || {
          style: {}
        }),
        nextButton: (jsPlayer.querySelector('.next-button') || {
          style: {}
        }),
        playlistButton: (jsPlayer.querySelector('.playlist-button') || {
          style: {}
        }),
        orderButton: (jsPlayer.querySelector('.order-button') || {
          style: {}
        }),
        shuffleButton: (jsPlayer.querySelector('.shuffle-button') || {
          style: {}
        }),
        titleText: (jsPlayer.querySelector('.title-text .title-link') ||
          jsPlayer.querySelector('.title-text') || {
          style: {}
        }),
        artistText: (jsPlayer.querySelector('.artist-text') || {
          style: {}
        }),
        seekInterval: null,
        trackCount: 0,
        playing: false,
        playlist: [],
        tracks: [],
        baseTracks: [],
        baseListItems: [],
        currentTrackId: null,
        shuffleEnabled: false,
        shuffleQueue: [],
        shuffleHistory: [],
        order: 'desc',
        debugPoll: null,
        durationPoll: null,
        idx: 0
      };

      jsPlayer.playClicked = function jsPlayerPlayClicked() {
        jsPlayer.bigPauseButton.style.display = 'block';
        jsPlayer.bigPlayButton.style.display = 'none';
        jsPlayer.pauseButton.style.display = 'block';
        jsPlayer.playButton.style.display = 'none';
        jsPlayer.playing = true;
        var playing = jsPlayer.player.play();
        if (playing && playing.catch) {
          // The error event covers a load that fails from here on; this
          // covers one that had already failed before play was pressed
          playing.catch(function() {
            if (jsPlayer.player.error) {
              jsPlayer.mediaFailed();
            }
          });
        }
        jsPlayer.seekInterval = setInterval(jsPlayer.updateSeek, 500);
        jsPlayer.waitForDuration();
        jsPlayer.startDebugPoll();
        jsPlayer.syncSelection();
      };
      jsPlayer.pauseClicked = function jsPlayerPauseClicked() {
        clearInterval(jsPlayer.seekInterval);
        if (jsPlayer.durationPoll) {
          clearInterval(jsPlayer.durationPoll);
          jsPlayer.durationPoll = null;
        }
        jsPlayer.stopDebugPoll();
        jsPlayer.bigPlayButton.style.display = 'block';
        jsPlayer.bigPauseButton.style.display = 'none';
        jsPlayer.playButton.style.display = 'block';
        jsPlayer.pauseButton.style.display = 'none';
        jsPlayer.playing = false;
        jsPlayer.player.pause();
        jsPlayer.syncSelection();
      };
      jsPlayer.mediaEnded = function jsPlayerMediaEnded() {
        var nextIdx = jsPlayer.getPlayableIdx(jsPlayer.getNextIdx);
        if (nextIdx !== null) {
        jsPlayer.playTrack(nextIdx);
          return;
        }
        jsPlayer.pauseClicked();
        if (!jsPlayer.shuffleEnabled) {
          jsPlayer.idx = 0;
          jsPlayer.loadTrack(jsPlayer.idx);
        }
      };
      // A track that won't load while playing: usually no signal, so carry on
      // with the next one stored on this device, or stop if there isn't one
      jsPlayer.mediaFailed = function jsPlayerMediaFailed() {
        if (!jsPlayer.playing) {
          return;
        }
        var nextIdx = jsPlayer.getPlayableIdx(jsPlayer.getNextIdx, true);
        if (nextIdx !== null) {
          jsPlayer.playTrack(nextIdx);
        } else {
          jsPlayer.pauseClicked();
        }
      };
      // Step with getNextIdx or getPrevIdx, passing over tracks that aren't
      // stored on this device (js/offline.js) when there's no signal. With
      // nothing to play that way, stays put and returns null
      jsPlayer.getPlayableIdx = function jsPlayerGetPlayableIdx(step, storedOnly) {
        var idx = jsPlayer.idx,
          queue = jsPlayer.shuffleQueue.slice(),
          history = jsPlayer.shuffleHistory.slice(),
          next = step();
        if (!vWin.lfOffline || (!storedOnly && vWin.navigator.onLine !== false)) {
          return storedOnly ? null : next;
        }
        while (next !== null && !vWin.lfOffline.has(jsPlayer.tracks[next].file)) {
          jsPlayer.idx = next;
          next = step();
        }
        jsPlayer.idx = idx;
        if (next === null) {
          jsPlayer.shuffleQueue = queue;
          jsPlayer.shuffleHistory = history;
        }
        return next;
      };
      // Tell js/offline.js the track, play state or order changed
      jsPlayer.announce = function jsPlayerAnnounce() {
        vDoc.dispatchEvent(new CustomEvent('player:change'));
      };
      jsPlayer.loadTracklist = function jsPlayerLoadPlaylist() {
        jsPlayer.playlist = jsPlayer.wrapList.tagName ? jsPlayer.wrapList.querySelectorAll('ol > li') : [];
        var len = jsPlayer.playlist.length,
          tmp, i;
        if (len > 0) {
          jsPlayer.wrap.classList.add('list-view');
          jsPlayer.trackCount = 0;
          jsPlayer.baseTracks = [];
          jsPlayer.baseListItems = [];
          for (i = jsPlayer.trackCount; i < len; i++) {
            if (!jsPlayer.playlist[i].dataset) {
              jsPlayer.playlist[i].dataset = {};
            }
            tmp = jsPlayer.playlist[i].querySelector('a');
            if (tmp.tagName && !jsPlayer.playlist[i].dataset.idx) {
              var durationText = tmp.dataset.duration ? decodeURIComponent(tmp.dataset.duration).replace(/^\s+|\s+$/g, '') : '';
              jsPlayer.playlist[i].dataset.baseIdx = jsPlayer.trackCount;
              jsPlayer.playlist[i].dataset.idx = jsPlayer.trackCount;
              jsPlayer.baseListItems.push(jsPlayer.playlist[i]);
              jsPlayer.baseTracks.push({
                'id': jsPlayer.trackCount,
                'file': tmp.href,
                'artist': tmp.dataset.artist ? 'by ' + decodeURIComponent(tmp.dataset.artist).replace(/^\s+|\s+$/g, '') : '&nbsp;',
                'playlisttitle': tmp.dataset.playlisttitle,
                'name': decodeURIComponent(tmp.textContent || tmp.innerText).replace(/^\s+|\s+$/g, ''),
                'imgurl': tmp.dataset.imgurl,
                'posturl': tmp.dataset.posturl,
                'postnumber': tmp.dataset.postnumber,
                'bytes': parseInt(tmp.dataset.length, 10) || 0,
                'durationText': durationText,
                'durationSeconds': jsPlayer.parseDuration(durationText)
              });
              jsPlayer.trackCount++;
            }
          }
          jsPlayer.loadPageItems();
          jsPlayer.applyOrder(jsPlayer.order);
        }
      };
      // Match the page list's rows (data-posturl) to tracks, by track id
      jsPlayer.loadPageItems = function jsPlayerLoadPageItems() {
        if (!jsPlayer.pageList.tagName) {
          return;
        }
        var byUrl = {};
        Array.prototype.forEach.call(jsPlayer.pageList.querySelectorAll('li[data-posturl]'), function(li) {
          byUrl[li.dataset.posturl] = li;
        });
        jsPlayer.baseTracks.forEach(function(track) {
          if (byUrl[track.posturl]) {
            jsPlayer.pageItems[track.id] = byUrl[track.posturl];
          }
        });
      };
      jsPlayer.loadTrack = function jsPlayerLoadTrack(idx) {
        jsPlayer.titleText[vDoc.body.textContent ? 'textContent' : 'innerHTML'] = jsPlayer.tracks[idx].name;
        jsPlayer.artistText[vDoc.body.textContent ? 'textContent' : 'innerHTML'] = jsPlayer.tracks[idx].artist;
        var postNumber = jsPlayer.wrap.querySelector('.post-number');
        if (postNumber) {
          postNumber.textContent = jsPlayer.tracks[idx].postnumber ? '#' + jsPlayer.tracks[idx].postnumber : '';
        }
        jsPlayer.player.src = jsPlayer.tracks[idx].file;
        jsPlayer.playlistTitle = jsPlayer.tracks[idx].playlisttitle;

        document.getElementById("thing").style.backgroundImage = "url('" + (jsPlayer.tracks[idx].imgurl ? jsPlayer.tracks[idx].imgurl : " ") + "')";

        jsPlayer.posturl = jsPlayer.tracks[idx].posturl;
        // Real links (target=_blank), so click, middle-click and the
        // right-click menu all work as expected
        Array.prototype.forEach.call(jsPlayer.wrap.querySelectorAll('.post-link'), function(link) {
          if (jsPlayer.posturl) {
            link.href = jsPlayer.posturl;
          } else {
            link.removeAttribute('href');
          }
        });
        jsPlayer.idx = idx;
        jsPlayer.currentTrackId = jsPlayer.tracks[idx].id;
        jsPlayer.syncSelection();
        if (jsPlayer.player.load) {
          jsPlayer.player.load();
        }
        jsPlayer.waitForDuration();
        jsPlayer.prefetchNextImage();
    };
      // Warm the cache with the upcoming track's artwork so the next track
      // change doesn't wait on a fresh request competing with the audio
      jsPlayer.prefetchNextImage = function jsPlayerPrefetchNextImage() {
        var nextIdx = null;
        if (jsPlayer.shuffleEnabled) {
          if (jsPlayer.shuffleQueue.length > 0) {
            nextIdx = jsPlayer.findIndexById(jsPlayer.shuffleQueue[0]);
          }
        } else if (jsPlayer.idx + 1 < jsPlayer.tracks.length) {
          nextIdx = jsPlayer.idx + 1;
        }
        if (nextIdx !== null && jsPlayer.tracks[nextIdx].imgurl) {
          jsPlayer.prefetchImg = new Image();
          jsPlayer.prefetchImg.src = jsPlayer.tracks[nextIdx].imgurl;
        }
      };
      // Space = play/pause, ←/→ = prev/next, s = shuffle, r = order,
      // Enter = open current post in a new tab. Plain keys (no modifier) like
      // most web players; modifier combos are left alone so browser
      // shortcuts (e.g. Cmd+← for back) still work.
      jsPlayer.keyPressed = function jsPlayerKeyPressed(event) {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat) {
          return;
        }
        var target = event.target || {},
          tag = target.tagName ? target.tagName.toLowerCase() : '';
        // Don't hijack typing. The seek bar (range input) keeps focus after
        // a click, so it's the one input where shortcuts still apply.
        if ((tag === 'input' && target.type !== 'range') || tag === 'textarea' ||
            tag === 'select' || target.isContentEditable) {
          return;
        }
        var key = (event.key || '').toLowerCase(); // caps lock still works
        if (key === ' ' || key === 'spacebar') {
          if (tag === 'button') {
            return; // space presses a focused button
          }
          event.preventDefault(); // otherwise space scrolls the playlist
          if (jsPlayer.playing) {
            jsPlayer.pauseClicked();
          } else {
            jsPlayer.playClicked();
          }
        } else if (key === 'arrowright') {
          jsPlayer.nextClicked(event);
        } else if (key === 'arrowleft') {
          jsPlayer.prevClicked(event);
        } else if (key === 's') {
          jsPlayer.toggleShuffle();
        } else if (key === 'r') {
          jsPlayer.toggleOrder();
        } else if (key === 'enter') {
          // A focused link/button already has its own Enter behaviour
          if (tag === 'a' || tag === 'button' || !jsPlayer.posturl) {
            return;
          }
          event.preventDefault();
          vWin.open(jsPlayer.posturl, '_blank', 'noopener');
        }
      };
      // Show a track: keep playing if we were, otherwise just load it
      jsPlayer.showTrack = function jsPlayerShowTrack(idx) {
        if (jsPlayer.playing) {
          jsPlayer.playTrack(idx);
        } else {
          jsPlayer.loadTrack(idx);
        }
      };
      jsPlayer.playTrack = function jsPlayerPlayTrack(idx, options) {
        jsPlayer.loadTrack(idx);
        if (options && options.resetShuffle && jsPlayer.shuffleEnabled) {
          jsPlayer.resetShuffleQueue();
        }
        jsPlayer.playClicked();
      };
      jsPlayer.listClicked = function jsPlayerListClicked(event) {
        clearInterval(jsPlayer.seekInterval);
        var parent = event.target.parentNode;
        if (parent.parentNode.tagName.toLowerCase() === 'ol') {
          event.preventDefault();
          // By track id, not list position: in shuffle the list is in play order
          jsPlayer.playTrack(jsPlayer.findIndexById(parseInt(parent.dataset.baseIdx, 10)), {
            resetShuffle: true
          });
        }
      };
      // A tap on a page-list thumbnail plays that minute (the title links
      // to the post)
      jsPlayer.pageThumbClicked = function jsPlayerPageThumbClicked(event) {
        var thumb = event.target.closest('.minute-thumb'),
          li = thumb && thumb.closest('li'),
          id;
        if (!li) {
          return;
        }
        Object.keys(jsPlayer.pageItems).forEach(function(key) {
          if (jsPlayer.pageItems[key] === li) {
            id = parseInt(key, 10);
          }
        });
        if (id === undefined) {
          return;
        }
        event.preventDefault();
        if (id !== jsPlayer.currentTrackId) {
          jsPlayer.playTrack(jsPlayer.findIndexById(id), { resetShuffle: true });
        } else if (!jsPlayer.playing) {
          jsPlayer.playClicked();
        }
      };
      jsPlayer.setDuration = function jsPlayerSetDuration() {
        var duration = jsPlayer.getDurationValue();
        var current = jsPlayer.player.currentTime || 0;
        if (isFinite(current)) {
          jsPlayer.currentTime[vDoc.body.textContent ? 'textContent' : 'innerHTML'] = jsPlayer.formatTime(current);
        }
        if (!duration || !isFinite(duration) || duration <= 0) {
          if (jsPlayer.tracks[jsPlayer.idx] && jsPlayer.tracks[jsPlayer.idx].durationText) {
            jsPlayer.durationTime[vDoc.body.textContent ? 'textContent' : 'innerHTML'] = jsPlayer.tracks[jsPlayer.idx].durationText;
          }
          return;
        }
        jsPlayer.durationTime[vDoc.body.textContent ? 'textContent' : 'innerHTML'] = jsPlayer.formatTime(duration);
        if (!jsPlayer.seeking) {
          jsPlayer.seekBar.value = 100 * current / duration;
        }
      };
      jsPlayer.updateSeek = function jsPlayerUpdateSeek() {
        // Mid-drag the bar shows where the user is pointing, not the audio position
        if (jsPlayer.seeking) {
          return;
        }
        var duration = jsPlayer.getDurationValue();
        var current = jsPlayer.player.currentTime || 0;
        if (isFinite(current)) {
          jsPlayer.currentTime[vDoc.body.textContent ? 'textContent' : 'innerHTML'] = jsPlayer.formatTime(current);
        }
        if (duration && isFinite(duration) && duration > 0) {
          jsPlayer.seekBar.value = 100 * current / duration;
          jsPlayer.durationTime[vDoc.body.textContent ? 'textContent' : 'innerHTML'] = jsPlayer.formatTime(duration);
        } else if (jsPlayer.tracks[jsPlayer.idx] && jsPlayer.tracks[jsPlayer.idx].durationText) {
          var fallbackSeconds = jsPlayer.tracks[jsPlayer.idx].durationSeconds;
          if (fallbackSeconds && isFinite(fallbackSeconds) && fallbackSeconds > 0) {
            jsPlayer.seekBar.value = 100 * current / fallbackSeconds;
          }
          jsPlayer.durationTime[vDoc.body.textContent ? 'textContent' : 'innerHTML'] = jsPlayer.tracks[jsPlayer.idx].durationText;
        }
      };
      // Seeking: tap anywhere on the bar, or press and drag. Pointer events
      // cover mouse, touch and pen alike; the pointer is captured so the drag
      // keeps tracking even when the finger/cursor leaves the bar. Audio keeps
      // playing during the drag and jumps on release, like the native control.
      jsPlayer.seeking = false;
      jsPlayer.seekPreview = function jsPlayerSeekPreview(event) {
        var rect = jsPlayer.seekBar.getBoundingClientRect();
        var percent = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
        jsPlayer.seekBar.value = percent * 100;
        var duration = jsPlayer.getDurationValue();
        if (duration && isFinite(duration)) {
          jsPlayer.currentTime[vDoc.body.textContent ? 'textContent' : 'innerHTML'] = jsPlayer.formatTime(percent * duration);
        }
      };
      jsPlayer.seekCommit = function jsPlayerSeekCommit() {
        var duration = jsPlayer.getDurationValue();
        if (duration && isFinite(duration) && duration > 0) {
          jsPlayer.player.currentTime = jsPlayer.seekBar.value * duration / 100;
        }
        jsPlayer.updateSeek();
      };
      jsPlayer.seekStart = function jsPlayerSeekStart(event) {
        if (event.button > 0) {
          return; // left button / touch / pen only
        }
        event.preventDefault(); // we drive the bar; stop the native thumb fighting us
        jsPlayer.seeking = true;
        if (jsPlayer.seekBar.setPointerCapture) {
          jsPlayer.seekBar.setPointerCapture(event.pointerId);
        }
        jsPlayer.seekBar.parentNode.classList.add('sel');
        jsPlayer.seekPreview(event);
      };
      jsPlayer.seekMove = function jsPlayerSeekMove(event) {
        if (jsPlayer.seeking) {
          jsPlayer.seekPreview(event);
        }
      };
      jsPlayer.seekEnd = function jsPlayerSeekEnd(event) {
        if (!jsPlayer.seeking) {
          return;
        }
        if (event.type !== 'pointercancel') {
          jsPlayer.seekPreview(event);
        }
        jsPlayer.seeking = false;
        jsPlayer.seekBar.parentNode.classList.remove('sel');
        if (event.type === 'pointercancel') {
          jsPlayer.updateSeek(); // abandoned: snap back to the audio position
        } else {
          jsPlayer.seekCommit();
        }
      };
      jsPlayer.prevClicked = function jsPlayerPrevClicked(event) {
        event.preventDefault();
        var prevIdx = jsPlayer.getPlayableIdx(jsPlayer.getPrevIdx);
        if (prevIdx !== null) {
          jsPlayer.idx = prevIdx;
          if (jsPlayer.playing) {
            jsPlayer.playTrack(jsPlayer.idx);
          } else {
            jsPlayer.loadTrack(jsPlayer.idx);
          }
        } else {
          jsPlayer.pauseClicked();
          if (!jsPlayer.shuffleEnabled) {
            jsPlayer.idx = 0;
            jsPlayer.loadTrack(jsPlayer.idx);
          }
        }
      };
      jsPlayer.nextClicked = function jsPlayerNextClicked(event) {
        event.preventDefault();
        var nextIdx = jsPlayer.getPlayableIdx(jsPlayer.getNextIdx);
        if (nextIdx !== null) {
          jsPlayer.idx = nextIdx;
          if (jsPlayer.playing) {
            jsPlayer.playTrack(jsPlayer.idx);
          } else {
            jsPlayer.loadTrack(jsPlayer.idx);
          }
        } else {
          jsPlayer.pauseClicked();
          if (!jsPlayer.shuffleEnabled) {
            jsPlayer.idx = 0;
            jsPlayer.loadTrack(jsPlayer.idx);
          }
        }
      };
      jsPlayer.playlistButtonClicked = function jsPlayerPlaylistButtonClicked() {
        jsPlayer.wrap.classList.toggle('show-list');
        jsPlayer.playlistButton.style.backgroundImage = (jsPlayer.wrap.classList.contains('show-list') && jsPlayer.wrap.style.backgroundImage) ? jsPlayer.wrap.style.backgroundImage : '';
      };
      jsPlayer.findIndexById = function jsPlayerFindIndexById(id) {
        var i;
        for (i = 0; i < jsPlayer.tracks.length; i++) {
          if (jsPlayer.tracks[i].id === id) {
            return i;
          }
        }
        return 0;
      };
      // Mark the current track in the playlist and the page list, and
      // whether it's playing
      jsPlayer.syncSelection = function jsPlayerSyncSelection() {
        var current = jsPlayer.currentTrackId;
        jsPlayer.baseListItems.forEach(function(li, id) {
          li.classList.toggle('sel', id === current);
        });
        Object.keys(jsPlayer.pageItems).forEach(function(key) {
          var id = parseInt(key, 10),
            li = jsPlayer.pageItems[key];
          li.classList.toggle('is-current', id === current);
          li.classList.toggle('is-playing', id === current && jsPlayer.playing);
        });
        jsPlayer.announce();
      };
      // Track ids in the order they'll play: the shuffle sequence (played,
      // then upcoming) when shuffle is on, otherwise the current order
      jsPlayer.playOrderIds = function jsPlayerPlayOrderIds() {
        if (jsPlayer.shuffleEnabled) {
          return jsPlayer.shuffleHistory.concat(jsPlayer.shuffleQueue);
        }
        return jsPlayer.tracks.map(function(track) {
          return track.id;
        });
      };
      // Put the playlist and the page list in play order
      jsPlayer.syncLists = function jsPlayerSyncLists() {
        var ol = jsPlayer.wrapList.tagName ? jsPlayer.wrapList.querySelector('ol') : null;
        jsPlayer.playOrderIds().forEach(function(id) {
          if (ol && jsPlayer.baseListItems[id]) {
            ol.appendChild(jsPlayer.baseListItems[id]);
          }
          if (jsPlayer.pageItems[id]) {
            jsPlayer.pageList.appendChild(jsPlayer.pageItems[id]);
          }
        });
        if (ol) {
          jsPlayer.playlist = jsPlayer.wrapList.querySelectorAll('ol > li');
        }
        jsPlayer.announce();
      };
      jsPlayer.applyOrder = function jsPlayerApplyOrder(order) {
        var indices = [],
          i;
        for (i = 0; i < jsPlayer.baseTracks.length; i++) {
          indices.push(i);
        }
        if (order === 'asc') {
          indices.reverse();
        }
        jsPlayer.tracks = indices.map(function(idx) {
          return jsPlayer.baseTracks[idx];
        });
        jsPlayer.order = order;
        jsPlayer.syncLists();
        if (jsPlayer.currentTrackId !== null) {
          jsPlayer.idx = jsPlayer.findIndexById(jsPlayer.currentTrackId);
          jsPlayer.syncSelection();
        }
        jsPlayer.updateOrderButton();
      };
      jsPlayer.updateOrderButton = function jsPlayerUpdateOrderButton() {
        if (!jsPlayer.orderButton.tagName) {
          return;
        }
        var isAsc = jsPlayer.order === 'asc';
        jsPlayer.orderButton.classList.toggle('active', isAsc);
        jsPlayer.orderButton.setAttribute('aria-pressed', isAsc ? 'true' : 'false');
        jsPlayer.orderButton.setAttribute('title', isAsc ? 'Order: oldest first' : 'Order: newest first');
      };
      jsPlayer.shuffleArray = function jsPlayerShuffleArray(array) {
        var i, j, temp;
        for (i = array.length - 1; i > 0; i--) {
          j = Math.floor(Math.random() * (i + 1));
          temp = array[i];
          array[i] = array[j];
          array[j] = temp;
        }
      };
      jsPlayer.resetShuffleQueue = function jsPlayerResetShuffleQueue() {
        var currentId = jsPlayer.currentTrackId;
        var remaining = [];
        var i;
        for (i = 0; i < jsPlayer.baseTracks.length; i++) {
          if (jsPlayer.baseTracks[i].id !== currentId) {
            remaining.push(jsPlayer.baseTracks[i].id);
          }
        }
        jsPlayer.shuffleArray(remaining);
        jsPlayer.shuffleQueue = remaining;
        jsPlayer.shuffleHistory = currentId !== null ? [currentId] : [];
        jsPlayer.syncLists();
      };
      jsPlayer.updateShuffleButton = function jsPlayerUpdateShuffleButton() {
        if (!jsPlayer.shuffleButton.tagName) {
          return;
        }
        jsPlayer.shuffleButton.classList.toggle('active', jsPlayer.shuffleEnabled);
        jsPlayer.shuffleButton.setAttribute('aria-pressed', jsPlayer.shuffleEnabled ? 'true' : 'false');
        jsPlayer.shuffleButton.setAttribute('title', jsPlayer.shuffleEnabled ? 'Shuffle: on' : 'Shuffle: off');
      };
      jsPlayer.waitForDuration = function jsPlayerWaitForDuration() {
        if (jsPlayer.durationPoll) {
          clearInterval(jsPlayer.durationPoll);
        }
        var attempts = 0;
        jsPlayer.durationPoll = setInterval(function() {
          attempts += 1;
          var duration = jsPlayer.player.duration;
          if (duration && isFinite(duration) && duration > 0) {
            clearInterval(jsPlayer.durationPoll);
            jsPlayer.durationPoll = null;
            jsPlayer.setDuration();
            return;
          }
          if (attempts > 40) {
            clearInterval(jsPlayer.durationPoll);
            jsPlayer.durationPoll = null;
          }
        }, 250);
      };
      jsPlayer.startDebugPoll = function jsPlayerStartDebugPoll() {
        if (jsPlayer.debugPoll || !window.location.search.includes('playerdebug=1')) {
          return;
        }
        jsPlayer.debugPoll = setInterval(function() {
          var duration = jsPlayer.player.duration;
          var seekableEnd = null;
          if (jsPlayer.player.seekable && jsPlayer.player.seekable.length > 0) {
            seekableEnd = jsPlayer.player.seekable.end(jsPlayer.player.seekable.length - 1);
          }
          console.log('[playerdebug]', {
            duration: duration,
            seekableEnd: seekableEnd,
            readyState: jsPlayer.player.readyState,
            networkState: jsPlayer.player.networkState,
            currentTime: jsPlayer.player.currentTime
          });
        }, 1000);
      };
      jsPlayer.stopDebugPoll = function jsPlayerStopDebugPoll() {
        if (jsPlayer.debugPoll) {
          clearInterval(jsPlayer.debugPoll);
          jsPlayer.debugPoll = null;
        }
      };
      jsPlayer.parseDuration = function jsPlayerParseDuration(value) {
        if (!value) {
          return null;
        }
        var parts = value.split(':').map(function(part) {
          return parseInt(part, 10);
        }).filter(function(part) {
          return !isNaN(part);
        });
        if (parts.length === 0) {
          return null;
        }
        if (parts.length === 3) {
          return parts[0] * 3600 + parts[1] * 60 + parts[2];
        }
        if (parts.length === 2) {
          return parts[0] * 60 + parts[1];
        }
        return parts[0];
      };
      jsPlayer.getDurationValue = function jsPlayerGetDurationValue() {
        var duration = jsPlayer.player.duration;
        if (duration && isFinite(duration) && duration > 0) {
          return duration;
        }
        if (jsPlayer.player.seekable && jsPlayer.player.seekable.length > 0) {
          var seekableEnd = jsPlayer.player.seekable.end(jsPlayer.player.seekable.length - 1);
          if (seekableEnd && isFinite(seekableEnd) && seekableEnd > 0) {
            return seekableEnd;
          }
        }
        if (jsPlayer.tracks[jsPlayer.idx] && jsPlayer.tracks[jsPlayer.idx].durationSeconds) {
          return jsPlayer.tracks[jsPlayer.idx].durationSeconds;
        }
        return null;
      };
      jsPlayer.toggleShuffle = function jsPlayerToggleShuffle() {
        jsPlayer.shuffleEnabled = !jsPlayer.shuffleEnabled;
        if (jsPlayer.shuffleEnabled) {
          // Jump straight to a random track; prev returns to the one we left
          jsPlayer.resetShuffleQueue();
          var nextIdx = jsPlayer.getPlayableIdx(jsPlayer.getNextIdx);
          if (nextIdx !== null) {
            jsPlayer.showTrack(nextIdx);
          }
        } else {
          jsPlayer.shuffleQueue = [];
          jsPlayer.shuffleHistory = [];
          jsPlayer.syncLists();
        }
        jsPlayer.updateShuffleButton();
      };
      jsPlayer.toggleOrder = function jsPlayerToggleOrder() {
        jsPlayer.applyOrder(jsPlayer.order === 'desc' ? 'asc' : 'desc');
        // Show the new first track (the old last one)
        jsPlayer.showTrack(0);
        if (jsPlayer.shuffleEnabled) {
          jsPlayer.resetShuffleQueue();
          jsPlayer.prefetchNextImage();
        }
      };
      jsPlayer.getNextIdx = function jsPlayerGetNextIdx() {
        if (jsPlayer.shuffleEnabled) {
          if (!jsPlayer.shuffleQueue || jsPlayer.shuffleQueue.length === 0) {
            return null;
          }
          var nextId = jsPlayer.shuffleQueue.shift();
          jsPlayer.shuffleHistory.push(nextId);
          return jsPlayer.findIndexById(nextId);
        }
        if (jsPlayer.idx + 1 < jsPlayer.trackCount) {
          return jsPlayer.idx + 1;
        }
        return null;
      };
      jsPlayer.getPrevIdx = function jsPlayerGetPrevIdx() {
        if (jsPlayer.shuffleEnabled) {
          if (jsPlayer.shuffleHistory.length > 1) {
            // Put the track we're leaving back at the front of the queue, so
            // next returns to it and the sequence (and lists) stay whole
            jsPlayer.shuffleQueue.unshift(jsPlayer.shuffleHistory.pop());
            return jsPlayer.findIndexById(jsPlayer.shuffleHistory[jsPlayer.shuffleHistory.length - 1]);
          }
          return null;
        }
        if (jsPlayer.idx - 1 > -1) {
          return jsPlayer.idx - 1;
        }
        return null;
      };
      jsPlayer.formatTime = function jsPlayerFormatTime(val) {
        var h = 0,
          m = 0,
          s;
        val = (parseInt(val, 10) || 0);
        if (val > 60 * 60) {
          h = parseInt(val / (60 * 60), 10);
          val -= h * 60 * 60;
        }
        if (val > 60) {
          m = parseInt(val / 60, 10);
          val -= m * 60;
        }
        s = val;
        val = (h > 0) ? h + ':' : '';
        val += (m > 0) ? ((m < 10 && h > 0) ? '0' : '') + m + ':' : '0:';
        val += ((s < 10) ? '0' : '') + s;
        return val;
      };
      jsPlayer.init = function jsPlayerInit() {
        if (!!vDoc.createElement('audio').canPlayType('audio/mpeg')) {
          if (jsPlayer.wrapList.tagName && jsPlayer.wrapList.querySelectorAll('ol > li').length > 0) {
            jsPlayer.loadTracklist();
          } else if (jsPlayer.wrap.tagName && jsPlayer.wrap.dataset.url) {
            jsPlayer.tracks = [{
              'file': jsPlayer.wrap.dataset.url,
              'artist': 'by-' + decodeURIComponent(jsPlayer.wrap.dataset.artist || 'unknown').replace(/^\s+|\s+$/g, ''),
              'name': decodeURIComponent(jsPlayer.wrap.dataset.title || '').replace(/^\s+|\s+$/g, '')
            }];
          }
          if (jsPlayer.tracks.length > 0 && jsPlayer.player) {
            jsPlayer.player.preload = 'metadata';
            jsPlayer.player.addEventListener('ended', jsPlayer.mediaEnded, true);
            jsPlayer.player.addEventListener('error', jsPlayer.mediaFailed, true);
            jsPlayer.player.addEventListener('loadedmetadata', jsPlayer.setDuration, true);
            jsPlayer.player.addEventListener('loadeddata', jsPlayer.setDuration, true);
            jsPlayer.player.addEventListener('durationchange', jsPlayer.setDuration, true);
            jsPlayer.player.addEventListener('progress', jsPlayer.setDuration, true);
            jsPlayer.player.addEventListener('canplay', jsPlayer.setDuration, true);
            jsPlayer.player.addEventListener('canplaythrough', jsPlayer.setDuration, true);
            jsPlayer.player.addEventListener('timeupdate', jsPlayer.updateSeek, true);
            if (jsPlayer.wrapList.tagName) {
              jsPlayer.wrapList.addEventListener('click', jsPlayer.listClicked, true);
            }
            if (jsPlayer.pageList.tagName) {
              jsPlayer.pageList.addEventListener('click', jsPlayer.pageThumbClicked);
            }
            if (jsPlayer.bigPlayButton.tagName) {
              jsPlayer.bigPlayButton.addEventListener('click', jsPlayer.playClicked, true);
              if (jsPlayer.bigPauseButton.tagName) {
                jsPlayer.bigPauseButton.addEventListener('click', jsPlayer.pauseClicked, true);
              }
            }
            if (jsPlayer.playButton.tagName) {
              jsPlayer.playButton.addEventListener('click', jsPlayer.playClicked, true);
              if (jsPlayer.pauseButton.tagName) {
                jsPlayer.pauseButton.addEventListener('click', jsPlayer.pauseClicked, true);
              }
            }
            if (jsPlayer.prevButton.tagName) {
              jsPlayer.prevButton.addEventListener('click', jsPlayer.prevClicked, true);
            }
            if (jsPlayer.nextButton.tagName) {
              jsPlayer.nextButton.addEventListener('click', jsPlayer.nextClicked, true);
            }
            if (jsPlayer.playlistButton.tagName) {
              jsPlayer.playlistButton.addEventListener('click', jsPlayer.playlistButtonClicked, true);
            }
            if (jsPlayer.orderButton.tagName) {
              jsPlayer.orderButton.addEventListener('click', jsPlayer.toggleOrder, true);
              jsPlayer.updateOrderButton();
            }
            if (jsPlayer.shuffleButton.tagName) {
              jsPlayer.shuffleButton.addEventListener('click', jsPlayer.toggleShuffle, true);
              jsPlayer.updateShuffleButton();
            }
            if (jsPlayer.seekBar.tagName) {
              jsPlayer.seekBar.addEventListener('pointerdown', jsPlayer.seekStart);
              jsPlayer.seekBar.addEventListener('pointermove', jsPlayer.seekMove);
              jsPlayer.seekBar.addEventListener('pointerup', jsPlayer.seekEnd);
              jsPlayer.seekBar.addEventListener('pointercancel', jsPlayer.seekEnd);
              // Non-pointer changes (assistive tech adjusting the slider)
              jsPlayer.seekBar.addEventListener('change', function() {
                if (!jsPlayer.seeking) {
                  jsPlayer.seekCommit();
                }
              });
            }
            vDoc.addEventListener('keydown', jsPlayer.keyPressed);
            jsPlayer.wrap.className += ' enabled';
            jsPlayer.loadTrack(jsPlayer.idx);
            if (vWin.lfOffline && jsPlayer.baseTracks.length) {
              vWin.lfOffline.start(jsPlayer);
            }
          }
        }
      };
      jsPlayer.init();
    }
  })(window || {});

});
