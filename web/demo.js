// This preview has no path to local notes, media devices or remote inference.
const demoMode = location.protocol === 'file:' || new URLSearchParams(location.search).has('demo')
function exampleData() {
  const time = (h, m) => new Date(2026, 3, 16, h, m).getTime()
  return {
    id: 5,
    feedback: [],
    notes: [
      {
        id: 5,
        source: 'Audio · Studio',
        time: time(16, 42),
        text: 'After Hours  /  First take\nA soft electric piano loop. Keep the little pause before the last chord.',
        tapes: [{ id: 'demo', time: time(16, 42), seconds: 16, end: 0, demo: true }],
      },
      {
        id: 4,
        source: 'Thought',
        time: time(16, 25),
        text: 'What if you could wind the tape with your thumb? Try it with the screen turned sideways, too.',
      },
      {
        id: 3,
        source: 'Screen · Design',
        time: time(15, 38),
        text: 'Cassette labels · Revision 04\nWarm ivory paper, ink-black type, a single vermilion stripe.',
      },
      {
        id: 2,
        source: 'Note',
        time: time(15, 16),
        text: 'లాంచ్ ఎప్పుడు? Monday at the listening room. Bring the two orange prototypes.',
      },
      {
        id: 1,
        source: 'Morning recap',
        time: time(11, 5),
        text: 'Listen back to the last eight bars. Then compare the reel speed on the small and large decks.',
      },
    ],
  }
}
