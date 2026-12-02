// BeeRoom phone tabs (ROOMS / CHAT / PEOPLE): which tab is showing, and the unread
// badge on ROOMS. Pure helpers so they can be tested without a store.

export type BeeTab = "rooms" | "chat" | "people";

type ChanLike = {id: number; type?: string; unread?: number; highlight?: number};
type NetLike = {channels: ChanLike[]};

// The rooms list wins over the people list: on a phone only one can cover the chat.
export const beeActiveTab = (sidebarOpen: boolean, userlistOpen: boolean): BeeTab =>
	sidebarOpen ? "rooms" : userlistOpen ? "people" : "chat";

// Unread messages in every room except the one on screen and the server window (its
// notices are not chat); mention = someone named you.
export const beeOtherUnread = (
	networks: NetLike[],
	activeId: number | undefined
): {count: number; mention: boolean} => {
	let count = 0;
	let mention = false;

	for (const net of networks) {
		for (const chan of net.channels) {
			if (chan.id === activeId || chan.type === "lobby") {
				continue;
			}

			count += chan.unread || 0;
			mention = mention || (chan.highlight || 0) > 0;
		}
	}

	return {count, mention};
};

// Badge text: up to 99, then "99+"; empty when nothing is unread.
export const beeBadgeText = (count: number): string =>
	count <= 0 ? "" : count > 99 ? "99+" : String(count);
