import {expect} from "vitest";
import {
	BEE_FLICK_MIN,
	BEE_FLICK_MS,
	BEE_SWIPE_MIN,
	beeSidebarSwipeBlocked,
	beeSwipeAction,
} from "../../../../client/js/helpers/beeSwipe";

const room = {roomsOpen: false, peopleOpen: false, hasPeople: true};
const peopleOpen = {...room, peopleOpen: true};
const slow = 600;

describe("beeSwipe", function () {
	it("a long swipe left in a channel opens the people list", function () {
		expect(beeSwipeAction(room, -BEE_SWIPE_MIN, 0, slow)).to.equal("open-people");
		expect(beeSwipeAction(room, -200, 30, slow)).to.equal("open-people");
	});

	it("a long swipe right closes the people list", function () {
		expect(beeSwipeAction(peopleOpen, BEE_SWIPE_MIN, 0, slow)).to.equal("close-people");
	});

	it("a quick flick counts even when it is short", function () {
		expect(beeSwipeAction(room, -BEE_FLICK_MIN, 0, BEE_FLICK_MS - 1)).to.equal("open-people");
		expect(beeSwipeAction(peopleOpen, BEE_FLICK_MIN, 5, 100)).to.equal("close-people");
	});

	it("ignores short or slow-and-short moves", function () {
		expect(beeSwipeAction(room, -(BEE_SWIPE_MIN - 1), 0, slow)).to.equal(null);
		expect(beeSwipeAction(room, -(BEE_FLICK_MIN - 1), 0, 50)).to.equal(null);
		expect(beeSwipeAction(room, -BEE_FLICK_MIN, 0, BEE_FLICK_MS)).to.equal(null);
		expect(beeSwipeAction(room, 0, 0, 50)).to.equal(null);
	});

	it("leaves mostly vertical moves to scrolling", function () {
		expect(beeSwipeAction(room, -120, 120, slow)).to.equal(null);
		expect(beeSwipeAction(room, -120, -200, slow)).to.equal(null);
		expect(beeSwipeAction(peopleOpen, 100, 150, slow)).to.equal(null);
	});

	it("a swipe left on the full-screen rooms list closes it, and nothing else", function () {
		const rooms = {...room, roomsOpen: true};
		expect(beeSwipeAction(rooms, -BEE_SWIPE_MIN, 0, slow)).to.equal("close-rooms");
		expect(beeSwipeAction(rooms, -BEE_FLICK_MIN, 0, 100)).to.equal("close-rooms");
		expect(beeSwipeAction(rooms, -(BEE_SWIPE_MIN - 1), 0, slow)).to.equal(null);
		expect(beeSwipeAction(rooms, -120, 160, slow)).to.equal(null);
		expect(beeSwipeAction(rooms, 200, 0, slow)).to.equal(null);
		expect(beeSwipeAction({...peopleOpen, roomsOpen: true}, 200, 0, slow)).to.equal(null);
	});

	it("has no people list to open in a query or the lobby", function () {
		expect(beeSwipeAction({...room, hasPeople: false}, -200, 0, slow)).to.equal(null);
	});

	it("leaves the swipe right to the rooms list while the people list is closed", function () {
		expect(beeSwipeAction(room, 200, 0, slow)).to.equal(null);
	});

	it("does not open the people list twice", function () {
		expect(beeSwipeAction(peopleOpen, -200, 0, slow)).to.equal(null);
	});

	it("blocks upstream's sidebar swipe only on a Bee phone with people open", function () {
		expect(beeSidebarSwipeBlocked(true, true, true)).to.equal(true);
		expect(beeSidebarSwipeBlocked(true, false, true)).to.equal(false);
		expect(beeSidebarSwipeBlocked(true, true, false)).to.equal(false);
		expect(beeSidebarSwipeBlocked(false, true, true)).to.equal(false);
	});
});
