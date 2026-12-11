// The one horizontal grid of the app shell. The header, the sticky paper
// context bar and the page content all take their side padding from
// SHELL_GUTTER, so their left edges always line up.
export const SHELL_GUTTER = "px-4 sm:px-6";

// The Daily Paper home is a reading column, not a data grid. It is anchored to
// the same left edge as the header (never centred, which would drift away from
// it on wide windows) and stops growing at this measure. Module pages with
// data grids keep the full width.
export const HOME_MEASURE = "max-w-none";
