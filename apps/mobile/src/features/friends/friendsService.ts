import {
  findPublicPerson,
  performFriendAction,
  type FriendAction,
} from "./friendsRepository";
import { cleanUsername } from "./username";

export async function searchUsername(input: string) {
  const username = cleanUsername(input);
  return findPublicPerson(username);
}

export async function changeFriendship(targetId: string, action: FriendAction) {
  await performFriendAction(targetId, action);
}
