// BeeRoom phone swipes in a room (Bee themes, narrow screens). The rooms list keeps
// upstream's sidebar swipe (Sidebar.vue: swipe right opens it); this adds the people
// list on the other side: swipe left in a room slides it in, swipe right closes it.
// Upstream closes the rooms list with a swipe left that starts beside it; on a phone
// the Bee rooms list fills the screen, so a swipe left on the list itself closes it.

export type BeeSwipeState = {
	roomsOpen: boolean; // the rooms list (sidebar) covers the room
	peopleOpen: boolean;
	hasPeople: boolean; // only channels have a people list
};

export type BeeSwipeAction = "open-people" | "close-people" | "close-rooms" | null;

// A swipe counts when it is mostly sideways (under 45 degrees, like upstream) and
// either long or a quick flick.
export const BEE_SWIPE_MIN = 80;
export const BEE_FLICK_MIN = 40;
export const BEE_FLICK_MS = 250;

export const beeSwipeAction = (
	state: BeeSwipeState,
	dx: number,
	dy: number,
	ms: number
): BeeSwipeAction => {
	const across = Math.abs(dx);

	if (across === 0 || Math.abs(dy) >= across) {
		return null;
	}

	if (across < BEE_SWIPE_MIN && !(ms < BEE_FLICK_MS && across >= BEE_FLICK_MIN)) {
		return null;
	}

	if (state.roomsOpen) {
		return dx < 0 ? "close-rooms" : null;
	}

	if (dx < 0 && !state.peopleOpen && state.hasPeople) {
		return "open-people";
	}

	if (dx > 0 && state.peopleOpen) {
		return "close-people";
	}

	return null;
};

// Upstream's sidebar swipe must sit out while the people list is open on a phone,
// or the swipe right that closes the people list would also open the rooms list.
export const beeSidebarSwipeBlocked = (isBee: boolean, peopleOpen: boolean, phone: boolean) =>
	isBee && peopleOpen && phone;
