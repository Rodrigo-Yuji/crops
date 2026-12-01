// Farm sizes (rows x cols, up to 4x4, either orientation) where a mix gets every
// plant a full family, keyed by how many of each seed one tile holds.
// Computed with the planner's own generator; mixes missing here are worked out
// in the browser on first use.
const FITS = {
  "3-3-3": ["1x2", "1x3", "1x4", "2x2", "2x3", "2x4", "3x3", "3x4", "4x4"],
  "2-2-1": ["2x2", "2x3", "2x4", "3x3", "3x4", "4x4"],
  "4-4":   ["1x1", "1x2", "1x3", "1x4", "2x2", "2x3", "2x4", "3x3", "3x4", "4x4"],
  "3-1-1": ["2x2", "2x3", "2x4", "3x4", "4x4"],
  "5-2-1": ["2x2", "2x3", "2x4", "3x4", "4x4"],
  "4-2-1": ["2x2", "2x3", "2x4", "3x3", "3x4", "4x4"],
  "5-3-1": ["2x2", "2x3", "2x4", "3x4", "4x4"],
  "4-2-2": ["1x2", "1x4", "2x2", "2x3", "2x4", "3x3", "3x4", "4x4"],
  "6-3":   ["1x2", "1x3", "1x4", "2x2", "2x3", "2x4", "3x3", "3x4", "4x4"],
};
