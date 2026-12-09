// @ts-nocheck
// BeeRoom: phone notifications sent by the IRC server itself (IRCv3 draft/webpush).
// The push payload is the IRC line, like
//   @time=...;msgid=... :Belon!u@host PRIVMSG #skinhead :Fhazal, server dah update?
// and these helpers turn it into the notification text. The service worker loads
// this file with importScripts(); the tests load it with require().
"use strict";

const BEE_PUSH_MAX_BODY = 300;

function beeUnescapeTag(value) {
	return value.replace(/\\(.)?/g, (_m, c) => {
		switch (c) {
			case ":":
				return ";";
			case "s":
				return " ";
			case "r":
				return "\r";
			case "n":
				return "\n";
			case undefined:
				return "";
			default:
				return c;
		}
	});
}

// Splits one IRC line into tags, prefix, command and params; null when it isn't one
function beeParseIrcLine(line) {
	if (typeof line !== "string") {
		return null;
	}

	let rest = line.replace(/[\r\n]+$/, "");
	const tags = {};
	let prefix = "";

	if (rest.startsWith("@")) {
		const space = rest.indexOf(" ");

		if (space < 0) {
			return null;
		}

		for (const pair of rest.slice(1, space).split(";")) {
			if (!pair) {
				continue;
			}

			const eq = pair.indexOf("=");
			const key = eq < 0 ? pair : pair.slice(0, eq);
			tags[key] = eq < 0 ? "" : beeUnescapeTag(pair.slice(eq + 1));
		}

		rest = rest.slice(space + 1).replace(/^ +/, "");
	}

	if (rest.startsWith(":")) {
		const space = rest.indexOf(" ");

		if (space < 0) {
			return null;
		}

		prefix = rest.slice(1, space);
		rest = rest.slice(space + 1).replace(/^ +/, "");
	}

	const params = [];

	while (rest) {
		if (rest.startsWith(":")) {
			params.push(rest.slice(1));
			break;
		}

		const space = rest.indexOf(" ");

		if (space < 0) {
			params.push(rest);
			break;
		}

		params.push(rest.slice(0, space));
		rest = rest.slice(space + 1).replace(/^ +/, "");
	}

	const command = (params.shift() || "").toUpperCase();

	if (!command) {
		return null;
	}

	const bang = prefix.indexOf("!");
	const at = prefix.indexOf("@");
	const nickEnd = bang >= 0 ? bang : at >= 0 ? at : prefix.length;

	return {tags, prefix, nick: prefix.slice(0, nickEnd), command, params};
}

// Drops IRC bold/colour/italic/... codes, so the lock screen shows plain text
function beeStripFormatting(text) {
	return text
		.replace(/\x03(?:\d{1,2}(?:,\d{1,2})?)?/g, "")
		.replace(/\x04(?:[0-9a-fA-F]{6}(?:,[0-9a-fA-F]{6})?)?/g, "")
		.replace(/[\x02\x0f\x11\x16\x1d\x1e\x1f]/g, "");
}

// The text of a PRIVMSG, with /me shown as "* nick waves"
function beePushText(nick, text) {
	let body = typeof text === "string" ? text : "";
	const action = /^\x01ACTION(?: (.*?))?\x01?$/.exec(body);

	if (action) {
		body = `* ${nick} ${action[1] || ""}`.trim();
	} else if (body.startsWith("\x01")) {
		return ""; // other CTCP: nothing to show
	}

	body = beeStripFormatting(body).replace(/\s+/g, " ").trim();

	if (body.length > BEE_PUSH_MAX_BODY) {
		body = body.slice(0, BEE_PUSH_MAX_BODY - 1) + "…";
	}

	return body;
}

// A push payload that is an IRC line -> what the notification says.
// null = not an IRC message we show (the old JSON payloads go the other way).
function beePushNotice(payload) {
	if (typeof payload !== "string" || !/^[@:]/.test(payload)) {
		return null;
	}

	const msg = beeParseIrcLine(payload);

	if (!msg || (msg.command !== "PRIVMSG" && msg.command !== "NOTICE") || !msg.nick) {
		return null;
	}

	const target = msg.params[0] || "";
	// "@#chan" (STATUSMSG) is still the channel
	const channel = target.replace(/^[~@%]+(?=[#&])/, "");
	const isChannel = /^[#&!+]/.test(channel);
	const chat = isChannel ? channel : msg.nick;
	const hidden = Object.prototype.hasOwnProperty.call(msg.tags, "beeircd.org/hidden");
	const text = hidden ? "" : beePushText(msg.nick, msg.params[1]);
	const time = Date.parse(msg.tags.time || "");

	return {
		title: isChannel
			? `${msg.nick} mentioned you in ${channel}`
			: `Private message from ${msg.nick}`,
		body: text || "Tap to read",
		// one notification per chat: a newer one replaces it
		tag: `bee-push-${chat.toLowerCase()}`,
		chat,
		timestamp: Number.isNaN(time) ? undefined : time,
	};
}

if (typeof module !== "undefined" && module.exports) {
	module.exports = {beeParseIrcLine, beeStripFormatting, beePushText, beePushNotice};
}
