import { SymbolView } from "expo-symbols";
import { colors } from "./theme";

const icons = {
  add: ["plus", "add"],
  send: ["arrow.up", "arrow_upward"],
  chat: ["bubble.left", "chat_bubble"],
  camera: ["camera", "photo_camera"],
  journal: ["book", "auto_stories"],
  friends: ["person.2", "group"],
  account: ["person.crop.circle", "account_circle"],
  gallery: ["photo.on.rectangle", "photo_library"],
  flip: ["arrow.triangle.2.circlepath.camera", "flip_camera_ios"],
  down: ["chevron.down", "keyboard_arrow_down"],
  up: ["chevron.up", "keyboard_arrow_up"],
  back: ["chevron.left", "chevron_left"],
  next: ["chevron.right", "chevron_right"],
  album: ["square.grid.2x2", "grid_view"],
  check: ["checkmark", "check"],
  refresh: ["arrow.clockwise", "refresh"],
  leaf: ["leaf", "eco"],
  close: ["xmark", "close"],
  clock: ["clock", "schedule"],
  paw: ["pawprint.fill", "pets"],
} as const;

export function Icon({
  name,
  size = 24,
  color = colors.ink,
}: {
  name: keyof typeof icons;
  size?: number;
  color?: string;
}) {
  const [ios, material] = icons[name];
  return (
    <SymbolView
      name={{ ios, android: material, web: material }}
      size={size}
      tintColor={color}
    />
  );
}
