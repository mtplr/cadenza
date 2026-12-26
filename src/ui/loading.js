// The percentage of the start-up screen: 20 once the code runs, up to 95 with the
// materials, 100 with the first picture. It never goes back.

const CODE = 20;
const MATERIALS = 75;
const ROOM_FILE = "room.hdr";
const ROOM_WEIGHT = 4; // by far the heaviest file: counted as four, and followed byte by byte

/** @param show receives the whole percentage each time it grows. */
export function createProgress(show) {
  let shown = 0;
  let room = 0; // 0..1
  let others = 0; // files other than the room
  let total = 11;
  const raise = (value) => {
    const next = Math.min(100, Math.floor(value));
    if (next <= shown) return;
    shown = next;
    show(next);
  };
  const update = () => raise(CODE + (MATERIALS * (others + ROOM_WEIGHT * room)) / (total - 1 + ROOM_WEIGHT));
  let roomFiles = 0;
  raise(CODE);
  return {
    room(fraction) {
      room = Math.max(room, Math.min(1, fraction));
      update();
    },
    /** From the loading manager: `loaded` of `count` files are in (or have failed). */
    file(url, loaded, count) {
      total = count;
      if (url.endsWith(ROOM_FILE)) {
        roomFiles = 1;
        room = 1;
      }
      others = loaded - roomFiles;
      update();
    },
    done: () => raise(100),
  };
}
