export const modes = {
  driving: { label: "驾车", color: "#395f80", dark: "#9dd5ff" },
  walking: { label: "步行", color: "#307766", dark: "#7be1c2" },
  riding: { label: "骑行", color: "#895b46", dark: "#ffc695" },
  transit: { label: "公交", color: "#745b90", dark: "#d6b8ff" }
};

// Single-stroke drawings shared by the interactive planner and the printed itinerary.
export const paths = {
  transit: "M5 6Q5 3 8 3H16Q19 3 19 6V16Q19 18 17 18H7Q5 18 5 16ZM5 12H19M8 15H9M15 15H16M9 18L6 21M15 18L18 21M10 6H14",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 6.5V12L15.5 14",
  driving: "M3 16V11L5.6 5.8Q6 5 7 5H17Q18 5 18.4 5.8L21 11V16Q21 17 20 17H4Q3 17 3 16ZM3 11L1.8 9M21 11L22.2 9M4 10.5H20M5 17V19M19 17V19M6.5 14H8M16 14H17.5",
  walking: "M15.7 3.7a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 1 1 3.6 0ZM6 12L7.7 8.7 12.5 7 15.8 11 19 11.8M12.5 7L11 13 15 16 16 22M10.8 13.4L8.8 18 5 21",
  riding: "M8.2 16.8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM22.8 16.8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM17 4.5a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 1 1 3.2 0ZM18.5 10H15L12 7 8 11.3 12 14 12 19",
  search: "M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM16 16L21 21",
  up: "M6 15L12 9 18 15",
  down: "M6 9L12 15 18 9",
  close: "M6 6L18 18M18 6L6 18",
  minus: "M5 12H19",
  plus: "M5 12H19M12 5V19",
  check: "M4 12L10 18 20 6",
  export: "M12 3V15M7 10L12 15 17 10M4 15V20H20V15",
  route: "M7 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM22 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM7 18H17a3 3 0 0 0 0-6H7a3 3 0 0 1 0-6H17"
};

export function icon(name) {
  return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + paths[name] + '"/></svg>';
}
