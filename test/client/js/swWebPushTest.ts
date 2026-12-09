import {expect} from "vitest";
import {createRequire} from "module";

// The service worker's helpers are a plain script (importScripts), so load them
// the CommonJS way
const sw = createRequire(import.meta.url)("../../../client/sw-webpush.js") as {
	beeParseIrcLine: (line: unknown) => any;
	beePushText: (nick: string, text: unknown) => string;
	beePushNotice: (payload: unknown) => any;
};

describe("service worker: IRC line pushes (draft/webpush)", () => {
	it("parses tags, prefix, command and params", () => {
		const msg = sw.beeParseIrcLine(
			"@time=2026-12-10T13:04:00.000Z;msgid=abc;x=a\\sb\\:c :Belon!u@cloak.host PRIVMSG #skinhead :Fhazal, server dah update?\r\n"
		);
		expect(msg.tags).to.deep.equal({
			time: "2026-12-10T13:04:00.000Z",
			msgid: "abc",
			x: "a b;c",
		});
		expect(msg.nick).to.equal("Belon");
		expect(msg.command).to.equal("PRIVMSG");
		expect(msg.params).to.deep.equal(["#skinhead", "Fhazal, server dah update?"]);
		expect(sw.beeParseIrcLine("@only-tags")).to.equal(null);
		expect(sw.beeParseIrcLine(5)).to.equal(null);
	});

	it("says who mentioned you in which channel", () => {
		const notice = sw.beePushNotice(
			"@time=2026-12-10T13:04:00.000Z :Belon!u@h PRIVMSG #skinhead :Fhazal, server dah update?"
		);
		expect(notice).to.deep.equal({
			title: "Belon mentioned you in #skinhead",
			body: "Fhazal, server dah update?",
			tag: "bee-push-#skinhead",
			chat: "#skinhead",
			timestamp: Date.parse("2026-12-10T13:04:00.000Z"),
		});
	});

	it("names the sender of a private message and hides hidden text", () => {
		const notice = sw.beePushNotice("@beeircd.org/hidden;msgid=x :Kaiser!k@h PRIVMSG Fhazal :");
		expect(notice.title).to.equal("Private message from Kaiser");
		expect(notice.body).to.equal("Tap to read");
		expect(notice.chat).to.equal("Kaiser");
		expect(notice.tag).to.equal("bee-push-kaiser");
		expect(notice.timestamp).to.equal(undefined);

		// the hidden tag wins even if some text came along
		expect(
			sw.beePushNotice("@beeircd.org/hidden :Kaiser!k@h PRIVMSG Fhazal :secret").body
		).to.equal("Tap to read");
		// empty text without the tag
		expect(sw.beePushNotice(":Kaiser!k@h PRIVMSG Fhazal :").body).to.equal("Tap to read");
	});

	it("shows /me, strips colours and keeps the body short", () => {
		expect(sw.beePushText("Belon", "\x01ACTION waves at Fhazal\x01")).to.equal(
			"* Belon waves at Fhazal"
		);
		expect(sw.beePushText("Belon", "\x01VERSION\x01")).to.equal("");
		expect(sw.beePushText("Belon", "\x02bold\x02 \x0304,01red\x03 \x1ditalic\x0f")).to.equal(
			"bold red italic"
		);
		const long = sw.beePushText("Belon", "x".repeat(1000));
		expect(long.length).to.equal(300);
		expect(long.endsWith("…")).to.equal(true);
	});

	it("treats a STATUSMSG target as the channel", () => {
		expect(sw.beePushNotice(":Belon PRIVMSG @#ops :Fhazal?").title).to.equal(
			"Belon mentioned you in #ops"
		);
	});

	it("leaves the old JSON payloads and other lines alone", () => {
		expect(sw.beePushNotice('{"type":"notification","title":"x"}')).to.equal(null);
		expect(sw.beePushNotice(":server.example 001 Fhazal :Welcome")).to.equal(null);
		expect(sw.beePushNotice(":Belon JOIN #skinhead")).to.equal(null);
		expect(sw.beePushNotice(undefined)).to.equal(null);
	});
});
