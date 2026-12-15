// Offline listening for the minutes player.
// - Tag pages and the player page get a "Save for offline" control that
//   stores the page, its audio and its pictures, in one cache per page.
//   A minute saved from two pages is downloaded once but stored twice, so
//   removing one page never breaks the other.
// - Wherever the player is, the next couple of tracks are stored while one
//   plays, so a short loss of signal doesn't stop the music.
// sw.js serves what's stored here. player.js calls window.lfOffline.start.
(function(vWin) {
  'use strict';
  var SAVED = 'lf-saved:', // + page path
    UPCOMING = 'lf-upcoming',
    LOOKAHEAD = 2,
    BATCHES = [20, 100], // smaller choices offered on longer lists
    WORKERS = 3,
    ATTEMPTS = 3,
    MATCH = { ignoreVary: true },
    vDoc = vWin.document,
    stored = {}, // audio URLs in any of our caches
    player = null;

  if (!('serviceWorker' in vWin.navigator) || !vWin.caches) {
    return;
  }

  function absolute(url) {
    return new URL(url, vWin.location.href).href;
  }

  function wait(ms) {
    return new Promise(function(resolve) { setTimeout(resolve, ms); });
  }

  // Relearn which audio is stored, across every tag and the lookahead
  function refreshStored() {
    return vWin.caches.keys().then(function(names) {
      return Promise.all(names.filter(function(name) {
        return name.indexOf(SAVED) === 0 || name === UPCOMING;
      }).map(function(name) {
        return vWin.caches.open(name).then(function(cache) { return cache.keys(); });
      }));
    }).then(function(lists) {
      var found = {};
      lists.forEach(function(requests) {
        requests.forEach(function(request) { found[request.url] = true; });
      });
      stored = found;
    });
  }

  // Tracks from the one after the current to the end, in play order
  function upcomingTracks() {
    var ids = player.playOrderIds();
    return ids.slice(ids.indexOf(player.currentTrackId) + 1).map(function(id) {
      return player.baseTracks[id];
    });
  }

  // ---- The next few tracks ----

  var lookaheadTimer = null,
    lookaheadBusy = false,
    lookaheadAgain = false;

  function lookahead() {
    var connection = vWin.navigator.connection,
      current, wanted;
    if (!player.playing || vWin.navigator.onLine === false || (connection && connection.saveData)) {
      return;
    }
    if (lookaheadBusy) {
      lookaheadAgain = true;
      return;
    }
    lookaheadBusy = true;
    current = player.baseTracks[player.currentTrackId].file;
    wanted = upcomingTracks().slice(0, LOOKAHEAD).map(function(track) { return track.file; });
    vWin.caches.open(UPCOMING).then(function(cache) {
      return cache.keys().then(function(requests) {
        return Promise.all(requests.map(function(request) {
          // Keep the current track: the player may still be reading it
          if (request.url !== current && wanted.indexOf(request.url) < 0) {
            return cache.delete(request, MATCH);
          }
        }));
      }).then(function() {
        return wanted.reduce(function(before, url) {
          return before.then(function() {
            return vWin.caches.match(url, MATCH);
          }).then(function(hit) {
            return hit || vWin.fetch(url).then(function(response) {
              return response.status === 200 ? cache.put(url, response) : null;
            });
          });
        }, Promise.resolve());
      });
    }).catch(function() {
      // No signal or no space: the player falls back to streaming
    }).then(refreshStored).catch(function() {}).then(function() {
      lookaheadBusy = false;
      if (lookaheadAgain) {
        lookaheadAgain = false;
        lookahead();
      }
    });
  }

  // ---- Save for offline ----

  function startSaver(box) {
    var pageUrl = vWin.location.origin + vWin.location.pathname,
      cacheName = SAVED + vWin.location.pathname,
      saved = {}, // URLs in this page's cache
      unavailable = {}, // audio the server doesn't have
      job = null, // the save in progress
      message = '';

    function tracks() {
      return player.baseTracks.filter(function(track) { return !unavailable[track.file]; });
    }
    function isSaved(track) {
      return !!saved[track.file];
    }
    function unsaved(list) {
      return list.filter(function(track) { return !isSaved(track); });
    }
    function megabytes(list) {
      var bytes = list.reduce(function(sum, track) { return sum + track.bytes; }, 0);
      return bytes >= 1e9 ? (bytes / 1e9).toFixed(1) + ' GB' :
        Math.max(1, Math.round(bytes / 1e6)) + ' MB';
    }
    function minutes(n) {
      return n + (n === 1 ? ' minute' : ' minutes');
    }

    // From the current track on, then whatever comes before it
    function nextBatch(size) {
      var ids = player.playOrderIds(),
        at = Math.max(0, ids.indexOf(player.currentTrackId));
      return unsaved(ids.slice(at).concat(ids.slice(0, at)).map(function(id) {
        return player.baseTracks[id];
      }).filter(function(track) { return !unavailable[track.file]; })).slice(0, size);
    }

    function readSaved() {
      return vWin.caches.has(cacheName).then(function(exists) {
        if (!exists) {
          return [];
        }
        return vWin.caches.open(cacheName).then(function(cache) { return cache.keys(); });
      }).then(function(requests) {
        saved = {};
        requests.forEach(function(request) { saved[request.url] = true; });
      });
    }

    function button(label, action) {
      var el = vDoc.createElement('button');
      el.type = 'button';
      el.textContent = label;
      el.addEventListener('click', action);
      return el;
    }

    function render() {
      var all = tracks(),
        left = unsaved(all),
        count = all.length - left.length,
        online = vWin.navigator.onLine !== false,
        text = message,
        status = vDoc.createElement('span'),
        buttons = [];
      if (job) {
        text = 'Saving ' + Math.min(job.done + 1, job.total) + ' of ' + job.total + '…';
        buttons.push(button('Cancel', function() { job.controller.abort(); }));
      } else {
        if (count) {
          text = (text ? text + ' ' : '') + (left.length ?
            count + ' of ' + minutes(all.length) + ' saved for offline.' :
            minutes(count) + ' saved for offline.');
        }
        BATCHES.forEach(function(size) {
          if (online && left.length > size * 1.5) {
            buttons.push(button('Save next ' + size + ' (' + megabytes(nextBatch(size)) + ')', function() {
              save(nextBatch(size));
            }));
          }
        });
        if (online && left.length) {
          buttons.push(button((count ? 'Save the rest' :
            buttons.length ? 'Save all ' + all.length : 'Save for offline') +
            ' (' + megabytes(left) + ')', function() { save(unsaved(tracks())); }));
        }
        if (count) {
          buttons.push(button('Remove', remove));
        }
      }
      status.setAttribute('role', 'status');
      status.textContent = text;
      box.textContent = '';
      [status].concat(buttons).forEach(function(el) { box.appendChild(el); });
      box.hidden = false;
      markRows();
    }

    function markRows() {
      player.baseTracks.forEach(function(track) {
        [player.baseListItems[track.id], player.pageItems[track.id]].forEach(function(row) {
          if (row) {
            row.classList.toggle('is-saved', isSaved(track));
          }
        });
      });
    }

    // Store one URL. Resolves false if the server doesn't have it; rejects
    // if it can't be fetched after a few tries, or there's no space
    function store(cache, url, signal, attempt) {
      return vWin.fetch(url, { signal: signal }).then(function(response) {
        if (response.status === 404) {
          return false;
        }
        if (response.status !== 200) {
          throw new Error('HTTP ' + response.status);
        }
        return cache.put(url, response).then(function() {
          saved[url] = true;
          return true;
        });
      }).catch(function(error) {
        if (signal.aborted || error.name === 'QuotaExceededError' || attempt >= ATTEMPTS) {
          throw error;
        }
        return wait(1000 * attempt).then(function() {
          return store(cache, url, signal, attempt + 1);
        });
      });
    }

    // The page itself, with the styles, scripts and fonts it needs. The page
    // goes in last, so a saved page never lacks its styles
    function savePage(cache, signal) {
      var html, needed;
      return vWin.fetch(pageUrl, { signal: signal, cache: 'no-cache' }).then(function(response) {
        if (response.status !== 200) {
          throw new Error('HTTP ' + response.status);
        }
        html = response;
        return response.clone().text();
      }).then(function(text) {
        var page = new DOMParser().parseFromString(text, 'text/html'),
          styles = [];
        needed = [];
        Array.prototype.forEach.call(page.querySelectorAll('link[rel="stylesheet"], script[src]'), function(el) {
          var url = absolute(el.getAttribute('href') || el.getAttribute('src'));
          if (url.indexOf(vWin.location.origin) === 0) {
            needed.push(url);
            if (el.tagName === 'LINK') {
              styles.push(url);
            }
          }
        });
        return Promise.all(styles.map(function(url) {
          return vWin.fetch(url, { signal: signal }).then(function(response) {
            return response.text();
          }).then(function(css) {
            (css.match(/url\([^)]+\.woff["']?\)/g) || []).forEach(function(match) {
              var font = new URL(match.replace(/^url\(["']?|["']?\)$/g, ''), url).href;
              if (needed.indexOf(font) < 0) {
                needed.push(font);
              }
            });
          });
        }));
      }).then(function() {
        return Promise.all(needed.map(function(url) {
          return saved[url] || store(cache, url, signal, 1);
        }));
      }).then(function() {
        return cache.put(pageUrl, html);
      }).then(function() {
        // Drop styles and scripts from earlier versions of the page
        return Promise.all(Object.keys(saved).filter(function(url) {
          return /\.(css|js)(\?|$)/.test(url) && needed.indexOf(url) < 0;
        }).map(function(url) {
          delete saved[url];
          return cache.delete(url, MATCH);
        }));
      });
    }

    // Pictures are a bonus: without them a minute still plays
    function savePictures(cache, track, signal) {
      var row = player.pageItems[track.id],
        thumb = row && row.querySelector('img');
      return Promise.all([track.imgurl, thumb && thumb.getAttribute('src')].filter(Boolean).map(function(src) {
        var url = absolute(src);
        return saved[url] || store(cache, url, signal, ATTEMPTS).catch(function(error) {
          if (signal.aborted || error.name === 'QuotaExceededError') {
            throw error;
          }
        });
      }));
    }

    function save(list) {
      var queue = list.slice(),
        controller = new AbortController(),
        signal = controller.signal,
        wakeLock = null;
      if (job || !queue.length) {
        return;
      }
      message = '';
      job = { done: 0, total: queue.length, controller: controller };
      render();
      // Ask the browser to keep the files, and the screen on while they
      // download (a locked phone suspends the page). Both are best effort
      if (vWin.navigator.storage && vWin.navigator.storage.persist) {
        vWin.navigator.storage.persist().catch(function() {});
      }
      function keepAwake() {
        if (!vWin.navigator.wakeLock || vDoc.visibilityState !== 'visible') {
          return;
        }
        vWin.navigator.wakeLock.request('screen').then(function(lock) {
          wakeLock = lock;
          if (!job) {
            lock.release();
          }
        }).catch(function() {});
      }
      keepAwake();
      // The browser drops the lock whenever the page is hidden
      vDoc.addEventListener('visibilitychange', keepAwake);
      vWin.caches.open(cacheName).then(function(cache) {
        function worker() {
          var track = queue.shift();
          if (!track) {
            return Promise.resolve();
          }
          return savePictures(cache, track, signal).then(function() {
            return store(cache, track.file, signal, 1);
          }).then(function(found) {
            if (!found) {
              unavailable[track.file] = true;
            }
            job.done += 1;
            render();
            return worker();
          });
        }
        var workers = [];
        return savePage(cache, signal).then(function() {
          for (var i = 0; i < WORKERS; i++) {
            workers.push(worker());
          }
          return Promise.all(workers);
        });
      }).catch(function(error) {
        var cancelled = signal.aborted;
        controller.abort(); // stop the other workers
        if (error.name === 'QuotaExceededError') {
          message = 'There’s no more room on this device.';
        } else if (!cancelled) {
          message = 'The download was interrupted.';
        }
      }).then(function() {
        job = null;
        vDoc.removeEventListener('visibilitychange', keepAwake);
        if (wakeLock) {
          wakeLock.release();
        }
        return Promise.all([readSaved(), refreshStored()]);
      }).then(render);
    }

    function remove() {
      message = '';
      vWin.caches.delete(cacheName).then(function() {
        return Promise.all([readSaved(), refreshStored()]);
      }).then(render);
    }

    function showConnection() {
      // The player page has no list below the player
      [player.wrapList, player.pageList].forEach(function(list) {
        if (list.classList) {
          list.classList.toggle('is-offline', vWin.navigator.onLine === false);
        }
      });
      render();
    }

    vWin.addEventListener('online', showConnection);
    vWin.addEventListener('offline', showConnection);
    // The next batch depends on what's playing and in what order
    vDoc.addEventListener('player:change', function() {
      if (!job) {
        render();
      }
    });
    readSaved().then(function() {
      showConnection();
      // Keep a saved page current (new minutes, new styles)
      if (saved[pageUrl] && vWin.navigator.onLine !== false) {
        return vWin.caches.open(cacheName).then(function(cache) {
          return savePage(cache, new AbortController().signal);
        });
      }
    }).catch(function() {});
  }

  vWin.lfOffline = {
    has: function(url) {
      return !!stored[url];
    },
    start: function(jsPlayer) {
      var box = vDoc.querySelector('.offline-saver');
      player = jsPlayer;
      vWin.navigator.serviceWorker.register('/main/sw.js').then(function() {
        return refreshStored();
      }).then(function() {
        if (box) {
          startSaver(box);
        }
        vDoc.addEventListener('player:change', function() {
          clearTimeout(lookaheadTimer);
          // Let the current track get going first
          lookaheadTimer = setTimeout(lookahead, 1500);
        });
      }).catch(function() {
        // Private windows and the like: the player streams as usual
      });
    }
  };
})(window);
