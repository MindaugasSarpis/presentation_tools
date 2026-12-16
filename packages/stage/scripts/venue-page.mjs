// Scripts the venue suite (scripts/venue.mjs) puts into its pages with addInitScript: each is serialised, so each
// uses nothing from outside itself. Here so node can hold them to account (test/venue-page.test.mjs).

// A track plays: its element has had a `playing` event since it last paused, of its own file. Review L6: the event of a
// spare's unlock (50 ms of SILENCE, a data: WAV, stage/soundtrack.js) counted, so for a track made on a spare the
// condition always held; and so did a priming play of the track's own file, paused at once. A `playing` of a data:
// source does not count, and a pause takes the mark back.
export const PLAYING_SEEN = () => {
  const play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function (...a) {
    if (!this.__playingSeen) {
      this.__playingSeen = true
      this.addEventListener('playing', () => { if (!/^data:/i.test(this.currentSrc || this.src || '')) this.__playedAt = performance.now() })
      this.addEventListener('pause', () => { this.__playedAt = null })
    }
    return play.apply(this, a)
  }
}
