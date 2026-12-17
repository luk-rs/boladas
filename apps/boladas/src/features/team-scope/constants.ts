export const MIN_TEAM_MEMBERS = 10;

export const PLAYER_EMOJIS = [
  "👱‍♂️",
  "👨‍🦰",
  "👨‍🦱",
  "👨",
  "👨‍🦳",
  "👴",
  "👨‍🦲",
  "🧔",
];

export const MANAGER_ROLES = new Set(["team_admin", "manager", "secretary"]);

/** Deterministically maps a player identifier to one of the squad avatar emojis. */
export function getPlayerAvatar(playerId: string, index = 0): string {
  let hash = 0;
  for (let i = 0; i < playerId.length; i += 1) {
    hash = (hash << 5) - hash + playerId.charCodeAt(i);
    hash |= 0;
  }
  const emojiIndex = Math.abs(hash) % PLAYER_EMOJIS.length;
  return PLAYER_EMOJIS[emojiIndex] || PLAYER_EMOJIS[index % PLAYER_EMOJIS.length] || "⚽";
}
