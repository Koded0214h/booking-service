export const SEAT_NUMBERS = Array.from({ length: 18 }, (_, i) => i + 1);

// Where each seat sits, as a row (from the front) and one of 4 columns:
// 2 beside the driver, four rows of 3 with an aisle, then 4 across the back.
export function seatPosition(number) {
  if (number <= 2) return { row: 0, column: number + 1 };
  if (number >= 15) return { row: 5, column: number - 15 };
  const index = number - 3;
  return { row: 1 + Math.floor(index / 3), column: [0, 1, 3][index % 3] };
}
