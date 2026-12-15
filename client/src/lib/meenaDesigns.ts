export const designs = [
  [6717, 'Tangerine', 'Rose Pink', 'orange', '#D46418'],
  [6720, 'Seafoam', 'Coral Red', 'green', '#78B8A8'],
  [6723, 'Petal Pink', 'Peacock Blue', 'pink', '#DC9499'],
  [6726, 'Ocean Blue', 'Indigo', 'blue', '#38879F'],
  [6729, 'Aqua', 'Aubergine', 'blue', '#77B0B2'],
  [6732, 'Ivory', 'Burnt Orange', 'cream', '#E6D7B4'],
  [6735, 'Ruby Red', 'Lilac', 'red', '#B8252F'],
  [6738, 'Forest Green', 'Antique Gold', 'green', '#214E41'],
  [6741, 'Pistachio', 'Blush Pink', 'green', '#BBCE63'],
  [6744, 'Scarlet', 'Peach Pink', 'red', '#C72E32'],
  [6747, 'Dusty Rose', 'Deep Violet', 'pink', '#CA9188'],
  [6750, 'Sky Blue', 'Magenta', 'blue', '#73C1D4'],
  [6753, 'Mint Green', 'Rust Red', 'green', '#75B59E'],
  [6756, 'Flame Orange', 'Copper', 'orange', '#D25D22'],
  [6759, 'Vermilion', 'Champagne', 'red', '#D52E22'],
  [6762, 'Marigold', 'Pearl Pink', 'orange', '#ED8619'],
  [6765, 'Jade Green', 'Pale Gold', 'green', '#45A88F'],
  [6768, 'Powder Blue', 'Crimson', 'blue', '#80B7C6'],
  [6771, 'Rose Red', 'Mauve', 'red', '#BC384B'],
  [6774, 'Turquoise', 'Pastel Pink', 'blue', '#249E9D'],
  [6777, 'Royal Purple', 'Bronze', 'purple', '#572687'],
  [6780, 'Garnet Red', 'Copper Gold', 'red', '#A5242A'],
  [6783, 'Saffron', 'Soft Gold', 'orange', '#E27B1C'],
] as const;

export type Design = typeof designs[number];
export const designSlug = (d: Design) => 'meenakari-' + d[1].toLowerCase().replaceAll(' ', '-') + '-' + d[0];
export const designPath = (d: Design) => '/products/' + designSlug(d) + '?catalogue=1';
